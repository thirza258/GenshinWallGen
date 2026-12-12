import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import AppConfig
from app.api.routes import router
from app.api.pixel import router as pixel_router
from app.api.pixel_projects import router as pixel_projects_router
from app.api.generation import router as generation_router, alias_router as generation_alias_router
from app.api.mcp import router as mcp_router
from app.auth.routes import router as auth_router
from app.services.generation_queue import get_generation_queue
from app.bot.scheduler import start_scheduler
from wallpaper_gen import preload_backgrounds


@asynccontextmanager
async def lifespan(app: FastAPI):
    start_scheduler()
    get_generation_queue().start()
    # Warm the background cache off the startup path so the API starts serving
    # immediately. Generation still lazily loads any image that is not warmed yet.
    app.state.background_preload = asyncio.create_task(
        asyncio.to_thread(preload_backgrounds, 1920, 1080)
    )
    yield
    task = getattr(app.state, "background_preload", None)
    if task is not None and not task.done():
        task.cancel()
    get_generation_queue().stop()
    # shutdown
    print("Application shutting down")


def create_app() -> FastAPI:
    app = FastAPI(
        title="GenshinWallCraft",
        version="1.0.0",
        lifespan=lifespan
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=AppConfig.CORS_ORIGINS,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.include_router(router)
    app.include_router(pixel_router)
    app.include_router(pixel_projects_router)
    app.include_router(generation_router)
    app.include_router(generation_alias_router)
    app.include_router(mcp_router)
    app.include_router(auth_router)
    return app


app = create_app()
