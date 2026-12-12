"""Queued generation API.

The legacy `/api/generate` endpoint stays synchronous. These endpoints expose
the persistent queue with job status, cancellation, batch submission and
history so CLI/agent/PWA clients can use a non-blocking contract.
"""

from __future__ import annotations

import os
import time
from collections import defaultdict, deque
from hmac import compare_digest
from typing import Optional

from fastapi import APIRouter, Header, HTTPException, Request
from pydantic import BaseModel, Field

from app.models.task import TasksPayload
from app.services.generation_queue import get_generation_queue

router = APIRouter()
alias_router = APIRouter()

try:
    _RATE_LIMIT = max(1, int(os.getenv("GENERATION_RATE_LIMIT", "30")))
except ValueError:
    _RATE_LIMIT = 30
_RATE_WINDOW = 60.0
_hits: dict[str, deque[float]] = defaultdict(deque)


class GenerationCreateRequest(BaseModel):
    tasks: TasksPayload
    label: Optional[str] = Field(default=None, max_length=160)
    priority: int = Field(default=50, ge=0, le=100)


class BatchItem(BaseModel):
    tasks: TasksPayload
    label: Optional[str] = Field(default=None, max_length=160)
    priority: int = Field(default=50, ge=0, le=100)


class GenerationBatchRequest(BaseModel):
    items: list[BatchItem] = Field(min_length=1, max_length=50)
    priority: int = Field(default=50, ge=0, le=100)


def _public_job(job: dict) -> dict:
    return {
        key: job.get(key)
        for key in (
            "id",
            "status",
            "priority",
            "progress",
            "attempts",
            "max_attempts",
            "label",
            "created_at",
            "updated_at",
            "started_at",
            "finished_at",
            "error",
            "result",
        )
    }


def _authorize(authorization: Optional[str]) -> None:
    expected = os.getenv("GENERATION_API_TOKEN", "").strip()
    if not expected:
        return
    supplied = (authorization or "").removeprefix("Bearer ").strip()
    if not supplied or not compare_digest(supplied, expected):
        raise HTTPException(status_code=401, detail="Invalid generation API token")


def _rate_limit(request: Request) -> None:
    key = request.headers.get("x-real-ip") or (request.client.host if request.client else "unknown")
    now = time.monotonic()
    bucket = _hits[key]
    while bucket and now - bucket[0] > _RATE_WINDOW:
        bucket.popleft()
    if len(bucket) >= _RATE_LIMIT:
        raise HTTPException(status_code=429, detail="Too many generation requests. Try again shortly.")
    bucket.append(now)


def _submit(request: GenerationCreateRequest):
    return _public_job(
        get_generation_queue().submit(
            request.tasks.model_dump(),
            user_id="guest",
            priority=request.priority,
            label=request.label,
        )
    )


@router.post("/generation", status_code=202)
async def create_generation(
    request: GenerationCreateRequest,
    http_request: Request,
    authorization: Optional[str] = Header(default=None),
):
    _authorize(authorization)
    _rate_limit(http_request)
    return _submit(request)


@router.get("/generation")
async def list_generations(limit: int = 50, authorization: Optional[str] = Header(default=None)):
    _authorize(authorization)
    return {"jobs": [_public_job(job) for job in get_generation_queue().list(limit)], "stats": get_generation_queue().stats()}


@router.get("/generation/{job_id}")
async def get_generation(job_id: str, authorization: Optional[str] = Header(default=None)):
    _authorize(authorization)
    job = get_generation_queue().get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Generation job not found")
    return _public_job(job)


@router.post("/generation/{job_id}/cancel")
async def cancel_generation(job_id: str, authorization: Optional[str] = Header(default=None)):
    _authorize(authorization)
    job = get_generation_queue().cancel(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Generation job not found")
    return _public_job(job)


@router.post("/generation/batch", status_code=202)
async def batch_generation(
    request: GenerationBatchRequest,
    http_request: Request,
    authorization: Optional[str] = Header(default=None),
):
    _authorize(authorization)
    _rate_limit(http_request)
    jobs = get_generation_queue().batch(
        [
            {
                "tasks": item.tasks.model_dump(),
                "label": item.label,
                "priority": item.priority,
            }
            for item in request.items
        ],
        user_id="guest",
        priority=request.priority,
    )
    return {"jobs": [_public_job(job) for job in jobs]}


# Alias the same contract under /api/generation for the existing frontend proxy.
@alias_router.post("/api/generation", status_code=202, include_in_schema=False)
async def api_create_generation(
    request: GenerationCreateRequest,
    http_request: Request,
    authorization: Optional[str] = Header(default=None),
):
    _authorize(authorization)
    _rate_limit(http_request)
    return _submit(request)


@alias_router.get("/api/generation", include_in_schema=False)
async def api_list_generations(limit: int = 50, authorization: Optional[str] = Header(default=None)):
    _authorize(authorization)
    return {"jobs": [_public_job(job) for job in get_generation_queue().list(limit)], "stats": get_generation_queue().stats()}


@alias_router.get("/api/generation/{job_id}", include_in_schema=False)
async def api_get_generation(job_id: str, authorization: Optional[str] = Header(default=None)):
    _authorize(authorization)
    job = get_generation_queue().get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Generation job not found")
    return _public_job(job)


@alias_router.post("/api/generation/{job_id}/cancel", include_in_schema=False)
async def api_cancel_generation(job_id: str, authorization: Optional[str] = Header(default=None)):
    _authorize(authorization)
    job = get_generation_queue().cancel(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Generation job not found")
    return _public_job(job)


@alias_router.post("/api/generation/batch", status_code=202, include_in_schema=False)
async def api_batch_generation(
    request: GenerationBatchRequest,
    http_request: Request,
    authorization: Optional[str] = Header(default=None),
):
    _authorize(authorization)
    _rate_limit(http_request)
    jobs = get_generation_queue().batch(
        [
            {
                "tasks": item.tasks.model_dump(),
                "label": item.label,
                "priority": item.priority,
            }
            for item in request.items
        ],
        user_id="guest",
        priority=request.priority,
    )
    return {"jobs": [_public_job(job) for job in jobs]}