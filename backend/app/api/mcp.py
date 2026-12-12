"""Minimal, real MCP server endpoint.

Implements JSON-RPC 2.0 over HTTP for the discovery card that was previously
advertised but unimplemented. Tools can inspect source images, submit queued
generations, query/cancel jobs and read guest wallpaper history. Resources
expose source images, generation jobs and the latest wallpaper.

Set MCP_API_TOKEN to require a bearer token. Rate limiting is per token/client.
"""

from __future__ import annotations

import json
import os
import time
import urllib.parse
from collections import defaultdict, deque
from hmac import compare_digest
from typing import Any, Optional

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse

from app.models.task import TasksPayload
from app.repositories.minio_repo import MinioRepository
from app.services.generation_queue import get_generation_queue
import wallpaper_gen

router = APIRouter()
try:
    _RATE_LIMIT = max(1, int(os.getenv("MCP_RATE_LIMIT", "60")))
except ValueError:
    _RATE_LIMIT = 60
_RATE_WINDOW = 60.0
_hits: dict[str, deque[float]] = defaultdict(deque)

PROTOCOL_VERSION = "2025-06-18"
SERVER_INFO = {"name": "genshinwallgen", "version": "1.0.0"}

TASK_SCHEMA = {
    "type": "object",
    "properties": {
        "id": {"type": "string"},
        "text": {"type": "string"},
        "done": {"type": "boolean", "default": False},
    },
    "required": ["text"],
}

TASKS_SCHEMA = {
    "type": "object",
    "properties": {
        "daily": {"type": "array", "items": TASK_SCHEMA, "maxItems": 50},
        "weekly": {"type": "array", "items": TASK_SCHEMA, "maxItems": 50},
        "notes": {"type": "string", "maxLength": 10000},
        "resolution": {"type": "string", "default": "1920x1080"},
        "image_id": {"type": "string"},
    },
    "additionalProperties": False,
}

TOOLS = [
    {
        "name": "genshinwallgen_list_source_images",
        "description": "List available source artwork filenames.",
        "inputSchema": {"type": "object", "properties": {}, "additionalProperties": False},
    },
    {
        "name": "genshinwallgen_list_resolutions",
        "description": "List supported wallpaper resolutions.",
        "inputSchema": {"type": "object", "properties": {}, "additionalProperties": False},
    },
    {
        "name": "genshinwallgen_create_generation",
        "description": "Queue a wallpaper generation from daily/weekly tasks and optional notes.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "tasks": TASKS_SCHEMA,
                "label": {"type": "string", "maxLength": 160},
                "priority": {"type": "integer", "minimum": 0, "maximum": 100, "default": 50},
            },
            "required": ["tasks"],
            "additionalProperties": False,
        },
    },
    {
        "name": "genshinwallgen_get_generation",
        "description": "Get a generation job by id.",
        "inputSchema": {
            "type": "object",
            "properties": {"job_id": {"type": "string"}},
            "required": ["job_id"],
            "additionalProperties": False,
        },
    },
    {
        "name": "genshinwallgen_cancel_generation",
        "description": "Cancel a queued or running generation job.",
        "inputSchema": {
            "type": "object",
            "properties": {"job_id": {"type": "string"}},
            "required": ["job_id"],
            "additionalProperties": False,
        },
    },
    {
        "name": "genshinwallgen_list_generations",
        "description": "List recent generation jobs and queue statistics.",
        "inputSchema": {
            "type": "object",
            "properties": {"limit": {"type": "integer", "minimum": 1, "maximum": 250, "default": 50}},
            "additionalProperties": False,
        },
    },
    {
        "name": "genshinwallgen_batch_generate",
        "description": "Queue several wallpaper generations in one call (max 50).",
        "inputSchema": {
            "type": "object",
            "properties": {
                "items": {
                    "type": "array",
                    "minItems": 1,
                    "maxItems": 50,
                    "items": {
                        "type": "object",
                        "properties": {
                            "tasks": TASKS_SCHEMA,
                            "label": {"type": "string", "maxLength": 160},
                            "priority": {"type": "integer", "minimum": 0, "maximum": 100},
                        },
                        "required": ["tasks"],
                        "additionalProperties": False,
                    },
                },
                "priority": {"type": "integer", "minimum": 0, "maximum": 100, "default": 50},
            },
            "required": ["items"],
            "additionalProperties": False,
        },
    },
    {
        "name": "genshinwallgen_get_latest_wallpaper",
        "description": "Get metadata for the most recent guest wallpaper.",
        "inputSchema": {"type": "object", "properties": {}, "additionalProperties": False},
    },
]

RESOLUTIONS = ["3840x2160", "2560x1440", "1920x1080", "1366x768", "1280x720"]


def _error(request_id: Any, code: int, message: str, data: Any = None) -> dict[str, Any]:
    payload = {"jsonrpc": "2.0", "id": request_id, "error": {"code": code, "message": message}}
    if data is not None:
        payload["error"]["data"] = data
    return payload


def _result(request_id: Any, result: Any) -> dict[str, Any]:
    return {"jsonrpc": "2.0", "id": request_id, "result": result}


def _auth(request: Request) -> Optional[JSONResponse]:
    expected = os.getenv("MCP_API_TOKEN", "").strip()
    if not expected:
        return None
    supplied = request.headers.get("authorization", "").removeprefix("Bearer ").strip()
    if not supplied:
        supplied = request.headers.get("x-mcp-token", "").strip()
    if not supplied or not compare_digest(supplied, expected):
        return JSONResponse(_error(None, -32001, "Unauthorized"), status_code=401)
    return None


def _rate(request: Request) -> Optional[JSONResponse]:
    token = request.headers.get("authorization", "") or request.headers.get("x-mcp-token", "")
    key = token or request.headers.get("x-real-ip") or (request.client.host if request.client else "unknown")
    now = time.monotonic()
    bucket = _hits[key]
    while bucket and now - bucket[0] > _RATE_WINDOW:
        bucket.popleft()
    if len(bucket) >= _RATE_LIMIT:
        return JSONResponse(_error(None, -32002, "Rate limit exceeded"), status_code=429)
    bucket.append(now)
    return None


def _public_job(job: dict[str, Any]) -> dict[str, Any]:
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


def _tool_ok(value: Any) -> dict[str, Any]:
    text = json.dumps(value, ensure_ascii=False)
    return {"content": [{"type": "text", "text": text}], "structuredContent": value}


def _tool_error(message: str) -> dict[str, Any]:
    return {"content": [{"type": "text", "text": message}], "isError": True}


def _tasks_payload(arguments: dict[str, Any]) -> TasksPayload:
    raw = arguments.get("tasks", arguments)
    if not isinstance(raw, dict):
        raise ValueError("tasks must be an object")
    payload = TasksPayload.model_validate(raw)
    return payload


def _source_resources() -> list[dict[str, Any]]:
    return [
        {
            "uri": f"genshinwallgen://source/{urllib.parse.quote(name)}",
            "name": name,
            "description": "Source wallpaper artwork",
            "mimeType": "application/json",
        }
        for name in wallpaper_gen.list_source_images()
    ]


def _resource_list() -> list[dict[str, Any]]:
    resources = [
        {
            "uri": "genshinwallgen://wallpaper/latest",
            "name": "Latest guest wallpaper",
            "description": "Metadata for the most recent anonymous wallpaper",
            "mimeType": "application/json",
        }
    ]
    resources.extend(_source_resources())
    for job in get_generation_queue().list(50):
        resources.append(
            {
                "uri": f"genshinwallgen://generation/{job['id']}",
                "name": f"Generation {job['id']}",
                "description": f"Generation job ({job.get('status')})",
                "mimeType": "application/json",
            }
        )
    return resources


def _read_resource(uri: str) -> dict[str, Any]:
    parsed = urllib.parse.urlparse(uri)
    if parsed.scheme != "genshinwallgen":
        raise ValueError("Unsupported resource scheme")
    if parsed.netloc == "source":
        name = urllib.parse.unquote(parsed.path.lstrip("/"))
        if name not in wallpaper_gen.list_source_images():
            raise ValueError("Source image not found")
        body = {"name": name, "url": f"/api/source-images/{urllib.parse.quote(name)}"}
    elif parsed.netloc == "generation":
        job = get_generation_queue().get(parsed.path.lstrip("/"))
        if not job:
            raise ValueError("Generation job not found")
        body = _public_job(job)
    elif parsed.netloc == "wallpaper" and parsed.path == "/latest":
        try:
            body = MinioRepository().get_latest_wallpaper_info_for_user(user_id="guest")
        except Exception as error:  # noqa: BLE001
            body = {"status": "no_wallpaper", "error": str(error)}
    else:
        raise ValueError("Resource not found")
    return {
        "contents": [
            {
                "uri": uri,
                "mimeType": "application/json",
                "text": json.dumps(body, ensure_ascii=False),
            }
        ]
    }


def _call_tool(name: str, arguments: dict[str, Any]) -> dict[str, Any]:
    queue = get_generation_queue()
    if name == "genshinwallgen_list_source_images":
        return _tool_ok({"images": wallpaper_gen.list_source_images()})
    if name == "genshinwallgen_list_resolutions":
        return _tool_ok({"resolutions": RESOLUTIONS})
    if name == "genshinwallgen_create_generation":
        payload = _tasks_payload(arguments)
        job = queue.submit(
            payload.model_dump(),
            user_id="guest",
            priority=int(arguments.get("priority", 50)),
            label=arguments.get("label"),
        )
        return _tool_ok(_public_job(job))
    if name == "genshinwallgen_get_generation":
        job = queue.get(str(arguments.get("job_id", "")))
        if not job:
            return _tool_error("Generation job not found")
        return _tool_ok(_public_job(job))
    if name == "genshinwallgen_cancel_generation":
        job = queue.cancel(str(arguments.get("job_id", "")))
        if not job:
            return _tool_error("Generation job not found")
        return _tool_ok(_public_job(job))
    if name == "genshinwallgen_list_generations":
        return _tool_ok(
            {
                "jobs": [_public_job(job) for job in queue.list(int(arguments.get("limit", 50)))],
                "stats": queue.stats(),
            }
        )
    if name == "genshinwallgen_batch_generate":
        items = arguments.get("items")
        if not isinstance(items, list) or not items:
            return _tool_error("items must be a non-empty array")
        if len(items) > 50:
            return _tool_error("Batch limit is 50 items")
        requests = []
        for item in items:
            if not isinstance(item, dict):
                return _tool_error("Each batch item must be an object")
            payload = _tasks_payload(item)
            requests.append(
                {
                    "tasks": payload.model_dump(),
                    "label": item.get("label"),
                    "priority": item.get("priority", arguments.get("priority", 50)),
                }
            )
        jobs = queue.batch(requests, user_id="guest", priority=int(arguments.get("priority", 50)))
        return _tool_ok({"jobs": [_public_job(job) for job in jobs]})
    if name == "genshinwallgen_get_latest_wallpaper":
        try:
            return _tool_ok(MinioRepository().get_latest_wallpaper_info_for_user(user_id="guest"))
        except Exception as error:  # noqa: BLE001
            return _tool_ok({"status": "no_wallpaper", "error": str(error)})
    return _tool_error(f"Unknown tool: {name}")


def _handle(payload: dict[str, Any]) -> Optional[dict[str, Any]]:
    if not isinstance(payload, dict) or payload.get("jsonrpc") != "2.0":
        return _error(None, -32600, "Invalid Request")
    request_id = payload.get("id")
    method = payload.get("method")
    params = payload.get("params") or {}
    if not isinstance(params, dict):
        return _error(request_id, -32602, "Invalid params")
    if method == "initialize":
        return _result(
            request_id,
            {
                "protocolVersion": PROTOCOL_VERSION,
                "capabilities": {
                    "tools": {"listChanged": False},
                    "resources": {"subscribe": False, "listChanged": False},
                    "prompts": {"listChanged": False},
                },
                "serverInfo": SERVER_INFO,
                "instructions": "Use genshinwallgen tools to inspect artwork and queue wallpaper generations.",
            },
        )
    if method in {"notifications/initialized", "initialized"}:
        return None
    if method == "ping":
        return _result(request_id, {})
    if method == "tools/list":
        return _result(request_id, {"tools": TOOLS})
    if method == "tools/call":
        name = params.get("name")
        arguments = params.get("arguments") or {}
        if not isinstance(name, str) or not isinstance(arguments, dict):
            return _error(request_id, -32602, "Invalid tool call")
        try:
            return _result(request_id, _call_tool(name, arguments))
        except Exception as error:  # noqa: BLE001 - tool errors are returned to the caller
            return _result(request_id, _tool_error(f"Tool execution failed: {error}"))
    if method == "resources/list":
        return _result(request_id, {"resources": _resource_list()})
    if method == "resources/read":
        uri = params.get("uri")
        if not isinstance(uri, str):
            return _error(request_id, -32602, "uri is required")
        try:
            return _result(request_id, _read_resource(uri))
        except ValueError as error:
            return _error(request_id, -32004, str(error))
    if method == "prompts/list":
        return _result(request_id, {"prompts": []})
    return _error(request_id, -32601, f"Method not found: {method}")


@router.post("/mcp")
async def mcp_endpoint(request: Request):
    auth_error = _auth(request)
    if auth_error:
        return auth_error
    rate_error = _rate(request)
    if rate_error:
        return rate_error
    try:
        payload = await request.json()
    except Exception:  # noqa: BLE001
        return JSONResponse(_error(None, -32700, "Parse error"), status_code=400)
    if isinstance(payload, list):
        responses = [response for item in payload if (response := _handle(item)) is not None]
        return JSONResponse(responses, status_code=200 if responses else 202)
    response = _handle(payload)
    if response is None:
        return JSONResponse({}, status_code=202)
    return JSONResponse(response, status_code=200)