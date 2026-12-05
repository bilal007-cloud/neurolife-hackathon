"""Runtime settings, read from environment variables (see .env.example)."""
from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]          # repo root (neurolife/)
API_DIR = Path(__file__).resolve().parents[1]       # services/api/


def _load_dotenv() -> None:
    env = API_DIR / ".env"
    if not env.exists():
        return
    for line in env.read_text().splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


_load_dotenv()


@dataclass
class Settings:
    data_dir: str = field(default_factory=lambda: os.getenv("DATA_DIR", str(API_DIR / "var")))
    database_url: str = field(default_factory=lambda: os.getenv("DATABASE_URL", ""))
    kb_dir: str = field(default_factory=lambda: os.getenv("KB_DIR", str(ROOT / "knowledge-base")))
    synthetic_dir: str = field(default_factory=lambda: os.getenv("SYNTHETIC_DIR", str(ROOT / "data" / "synthetic_reports")))
    encryption_key: str = field(default_factory=lambda: os.getenv("VAULT_KEY", ""))

    # LLM (optional). Any OpenAI-compatible endpoint works: OpenAI, Groq, OpenRouter,
    # Together, a LiteLLM proxy, or a local Ollama server (http://localhost:11434/v1).
    llm_base_url: str = field(default_factory=lambda: os.getenv("LLM_BASE_URL", ""))
    llm_api_key: str = field(default_factory=lambda: os.getenv("LLM_API_KEY", ""))
    llm_model: str = field(default_factory=lambda: os.getenv("LLM_MODEL", ""))
    llm_timeout: float = field(default_factory=lambda: float(os.getenv("LLM_TIMEOUT", "60")))

    # Built web app (apps/mobile/dist). When present the API also serves it, so one deploy runs both.
    web_dir: str = field(default_factory=lambda: os.getenv("WEB_DIR", str(ROOT / "apps" / "mobile" / "dist")))

    free_reports_per_month: int = field(default_factory=lambda: int(os.getenv("FREE_REPORTS_PER_MONTH", "0")))
    cors_origins: str = field(default_factory=lambda: os.getenv("CORS_ORIGINS", "*"))

    @property
    def llm_enabled(self) -> bool:
        return bool(self.llm_base_url and self.llm_model)

    @property
    def db_url(self) -> str:
        if self.database_url:
            return self.database_url
        Path(self.data_dir).mkdir(parents=True, exist_ok=True)
        return f"sqlite:///{Path(self.data_dir) / 'neurolife.db'}"


settings = Settings()
