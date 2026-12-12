"""Persistent generation queue shared by the web API and MCP endpoint.

The queue owns job state, priority ordering, retries, cancellation and a small
history. Rendering itself remains in the existing generation service; the queue
simply schedules it on a background worker so HTTP/MCP requests return
immediately with a job id.
"""

from __future__ import annotations

import hashlib
import json
import os
import queue
import threading
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable, Optional

JOB_STATUSES = {"queued", "running", "completed", "failed", "cancelled", "retrying"}
ACTIVE_STATUSES = {"queued", "running", "retrying"}
MAX_HISTORY = 250


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _default_store_path() -> Path:
    configured = os.getenv("GWG_JOB_STORE")
    if configured:
        return Path(configured)
    # /app/data inside the container; <repo>/data in a source checkout.
    # __file__ is <root>/backend/app/services/generation_queue.py.
    return Path(__file__).resolve().parents[3] / "data" / "generation_jobs.json"


def _default_runner(tasks_data: dict[str, Any], user_id: str) -> dict[str, Any]:
    from app.services.generation import generate_and_upload_for_user

    return generate_and_upload_for_user(tasks_data, user_id=user_id)


class GenerationQueue:
    def __init__(
        self,
        runner: Optional[Callable[[dict[str, Any], str], dict[str, Any]]] = None,
        store_path: Optional[Path] = None,
        workers: int = 1,
        max_attempts: int = 2,
        retry_delay_seconds: float = 2.0,
    ) -> None:
        self.runner = runner or _default_runner
        self.store_path = Path(store_path) if store_path else _default_store_path()
        self.workers = max(1, min(4, int(workers)))
        self.max_attempts = max(1, min(5, int(max_attempts)))
        self.retry_delay_seconds = max(0.0, float(retry_delay_seconds))
        self._lock = threading.RLock()
        self._jobs: dict[str, dict[str, Any]] = {}
        self._queue: queue.PriorityQueue[tuple[int, float, str]] = queue.PriorityQueue()
        self._threads: list[threading.Thread] = []
        self._stop = threading.Event()
        self._started = False
        self._load()

    # ------------------------------------------------------------------ persistence
    def _load(self) -> None:
        try:
            raw = json.loads(self.store_path.read_text("utf-8"))
        except (FileNotFoundError, json.JSONDecodeError, OSError):
            return
        jobs = raw.get("jobs") if isinstance(raw, dict) else raw
        if not isinstance(jobs, dict):
            return
        with self._lock:
            for job_id, job in jobs.items():
                if not isinstance(job, dict) or job.get("status") not in JOB_STATUSES:
                    continue
                if job.get("status") in {"running", "retrying", "queued"}:
                    # Interrupted work is recovered as queued on restart.
                    job["status"] = "queued"
                    job["progress"] = 0
                    job["error"] = None
                    job["updated_at"] = _now()
                    self._queue.put(
                        (-int(job.get("priority", 50)), float(job.get("created_ts", time.time())), job_id)
                    )
                self._jobs[job_id] = job
            self._prune_locked()

    def _persist_locked(self) -> None:
        self.store_path.parent.mkdir(parents=True, exist_ok=True)
        payload = json.dumps({"version": 1, "jobs": self._jobs}, indent=2)
        temp = self.store_path.with_suffix(f"{self.store_path.suffix}.{os.getpid()}.tmp")
        temp.write_text(payload, "utf-8")
        os.replace(temp, self.store_path)

    def _prune_locked(self) -> None:
        finished = [
            (job.get("finished_at") or job.get("created_at") or "", job_id)
            for job_id, job in self._jobs.items()
            if job.get("status") not in ACTIVE_STATUSES
        ]
        if len(finished) <= MAX_HISTORY:
            return
        finished.sort()
        for _, job_id in finished[: max(0, len(finished) - MAX_HISTORY)]:
            self._jobs.pop(job_id, None)

    # ------------------------------------------------------------------ lifecycle
    def start(self) -> None:
        with self._lock:
            if self._started:
                return
            self._started = True
            self._stop.clear()
        for index in range(self.workers):
            thread = threading.Thread(
                target=self._worker,
                name=f"gwg-generation-{index + 1}",
                daemon=True,
            )
            thread.start()
            self._threads.append(thread)
        # Requeue persisted queued jobs.
        for job_id, job in list(self._jobs.items()):
            if job.get("status") == "queued":
                self._queue.put((-int(job.get("priority", 50)), float(job.get("created_ts", time.time())), job_id))

    def stop(self) -> None:
        self._stop.set()
        for _ in self._threads:
            self._queue.put((0, time.time(), "__stop__"))
        for thread in self._threads:
            thread.join(timeout=1.0)
        self._threads.clear()
        with self._lock:
            self._started = False

    # ------------------------------------------------------------------ queue
    def submit(
        self,
        tasks_data: dict[str, Any],
        *,
        user_id: str = "guest",
        priority: int = 50,
        label: Optional[str] = None,
        max_attempts: Optional[int] = None,
    ) -> dict[str, Any]:
        data = dict(tasks_data)
        dedupe_key = self._dedupe_key(data, user_id)
        with self._lock:
            for job in self._jobs.values():
                if job.get("dedupe_key") == dedupe_key and job.get("status") in ACTIVE_STATUSES:
                    return dict(job)
            job_id = f"job_{uuid.uuid4().hex[:16]}"
            now = _now()
            job = {
                "id": job_id,
                "status": "queued",
                "priority": max(0, min(100, int(priority))),
                "progress": 0,
                "attempts": 0,
                "max_attempts": max_attempts or self.max_attempts,
                "tasks": data,
                "user_id": user_id or "guest",
                "label": label,
                "dedupe_key": dedupe_key,
                "created_at": now,
                "created_ts": time.time(),
                "updated_at": now,
                "started_at": None,
                "finished_at": None,
                "error": None,
                "result": None,
            }
            self._jobs[job_id] = job
            self._persist_locked()
            self._queue.put((-job["priority"], job["created_ts"], job_id))
            return dict(job)

    def batch(
        self,
        requests: list[dict[str, Any]],
        *,
        user_id: str = "guest",
        priority: int = 50,
    ) -> list[dict[str, Any]]:
        jobs = []
        for request in requests[:50]:
            tasks_data = request.get("tasks") or request.get("tasks_data") or request
            jobs.append(
                self.submit(
                    tasks_data,
                    user_id=user_id,
                    priority=request.get("priority", priority),
                    label=request.get("label"),
                )
            )
        return jobs

    def get(self, job_id: str) -> Optional[dict[str, Any]]:
        with self._lock:
            job = self._jobs.get(job_id)
            return dict(job) if job else None

    def list(self, limit: int = 50) -> list[dict[str, Any]]:
        with self._lock:
            jobs = sorted(self._jobs.values(), key=lambda job: job.get("created_at") or "", reverse=True)
            return [dict(job) for job in jobs[: max(1, min(250, int(limit)))]]

    def stats(self) -> dict[str, int]:
        with self._lock:
            counts = {status: 0 for status in JOB_STATUSES}
            for job in self._jobs.values():
                counts[job.get("status", "failed")] = counts.get(job.get("status", "failed"), 0) + 1
            counts["total"] = len(self._jobs)
            return counts

    def cancel(self, job_id: str) -> Optional[dict[str, Any]]:
        with self._lock:
            job = self._jobs.get(job_id)
            if not job:
                return None
            if job["status"] in {"completed", "failed", "cancelled"}:
                return dict(job)
            job["status"] = "cancelled"
            job["finished_at"] = _now()
            job["updated_at"] = job["finished_at"]
            job["error"] = "Cancelled by user."
            self._persist_locked()
            return dict(job)

    # ------------------------------------------------------------------ worker
    def _worker(self) -> None:
        while not self._stop.is_set():
            try:
                _, _, job_id = self._queue.get(timeout=0.5)
            except queue.Empty:
                continue
            if job_id == "__stop__":
                return
            with self._lock:
                job = self._jobs.get(job_id)
                if not job or job["status"] != "queued":
                    continue
                job["status"] = "running"
                job["progress"] = 0.05
                job["attempts"] = int(job.get("attempts", 0)) + 1
                job["started_at"] = job.get("started_at") or _now()
                job["updated_at"] = _now()
                self._persist_locked()
                tasks_data = dict(job["tasks"])
                user_id = job.get("user_id", "guest")
            try:
                result = self.runner(tasks_data, user_id)
                with self._lock:
                    job = self._jobs.get(job_id)
                    if not job or job["status"] == "cancelled":
                        continue
                    job["status"] = "completed"
                    job["progress"] = 1
                    job["result"] = result
                    job["finished_at"] = _now()
                    job["updated_at"] = job["finished_at"]
                    self._persist_locked()
            except Exception as error:  # noqa: BLE001 - job errors are reported to clients
                with self._lock:
                    job = self._jobs.get(job_id)
                    if not job or job["status"] == "cancelled":
                        continue
                    job["error"] = str(error)
                    job["updated_at"] = _now()
                    if int(job.get("attempts", 0)) < int(job.get("max_attempts", self.max_attempts)):
                        job["status"] = "retrying"
                        job["progress"] = 0
                        self._persist_locked()
                        timer = threading.Timer(
                            self.retry_delay_seconds * max(1, int(job.get("attempts", 1))),
                            self._requeue,
                            args=(job_id,),
                        )
                        timer.daemon = True
                        timer.start()
                    else:
                        job["status"] = "failed"
                        job["finished_at"] = _now()
                        self._persist_locked()

    def _requeue(self, job_id: str) -> None:
        if self._stop.is_set():
            return
        with self._lock:
            job = self._jobs.get(job_id)
            if not job or job["status"] != "retrying":
                return
            job["status"] = "queued"
            job["updated_at"] = _now()
            self._persist_locked()
            self._queue.put((-int(job.get("priority", 50)), float(job.get("created_ts", time.time())), job_id))

    @staticmethod
    def _dedupe_key(tasks_data: dict[str, Any], user_id: str) -> str:
        payload = json.dumps({"tasks": tasks_data, "user_id": user_id}, sort_keys=True, separators=(",", ":"))
        return hashlib.sha256(payload.encode("utf-8")).hexdigest()


_queue_lock = threading.Lock()
_queue: Optional[GenerationQueue] = None


def get_generation_queue() -> GenerationQueue:
    global _queue
    with _queue_lock:
        if _queue is None:
            _queue = GenerationQueue()
        return _queue