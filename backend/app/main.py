import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded

from app.deps import limiter
from app.routers import connection, demo, gemini, health, history, runs, tests
from app.settings import get_settings


def create_app() -> FastAPI:
    settings = get_settings()
    if settings.is_production and settings.allow_local_targets:
        logging.getLogger(__name__).warning(
            "ALLOW_LOCAL_TARGETS is ignored in production; SSRF protection stays on.")
    app = FastAPI(title="EvalLens API", version="0.1.0")
    app.state.limiter = limiter
    app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)  # type: ignore[arg-type]
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=False,  # auth is a bearer header, not cookies
        allow_methods=["GET", "POST", "DELETE"],
        allow_headers=["Content-Type", "Authorization", "X-Gemini-Key"],
        max_age=600,
    )
    app.include_router(health.router)
    app.include_router(connection.router)
    app.include_router(gemini.router)
    app.include_router(tests.router)
    app.include_router(runs.router)
    app.include_router(demo.router)
    app.include_router(history.router)
    return app


app = create_app()
