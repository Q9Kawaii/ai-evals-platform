"""Single source of configuration. Read env vars only through `get_settings()`."""

from functools import lru_cache
from pathlib import Path

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=Path(__file__).resolve().parents[1] / ".env", env_file_encoding="utf-8", extra="ignore")

    env: str = "development"
    cors_origins: str = "http://localhost:5173"
    allow_local_targets: bool = False

    gemini_model: str = "gemini-3.5-flash-lite"
    demo_gemini_key: SecretStr | None = None

    supabase_url: str = ""
    supabase_service_role_key: SecretStr | None = None
    supabase_jwt_secret: SecretStr | None = None
    jwt_leeway_s: int = 30  # raise locally if your PC clock drifts

    # Limits (PLAN §8)
    max_tests_per_run: int = 50
    run_concurrency: int = 3
    target_timeout_s: float = 30.0
    target_first_call_timeout_s: float = 60.0
    max_response_bytes: int = 1_000_000
    max_sample_text_chars: int = 200_000
    job_ttl_s: int = Field(default=2 * 60 * 60)

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def is_production(self) -> bool:
        return self.env.lower() == "production"


@lru_cache
def get_settings() -> Settings:
    return Settings()
