from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

_REPO_ROOT = Path(__file__).resolve().parent.parent.parent
_DEFAULT_OQS_INSTALL = str((_REPO_ROOT / "liboqs" / "install").resolve())


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8")

    app_name: str = "QuantumShield Identity"
    debug: bool = True
    api_prefix: str = "/api/v1"
    secret_key: str = "change-me-in-production-use-openssl-rand"
    access_token_expire_minutes: int = 2
    database_url: str = "sqlite+aiosqlite:///./quantumshield.db"
    cors_origins: list[str] = ["http://localhost:5173", "http://localhost:3000"]
    # PQC algorithm identifiers (liboqs: Kyber768, Dilithium3)
    default_kem: str = "Kyber768"
    default_sig: str = "Dilithium3"
    # Native liboqs install prefix (<repo>/liboqs/install). Override via OQS_INSTALL_PATH.
    oqs_install_path: str | None = _DEFAULT_OQS_INSTALL


settings = Settings()
