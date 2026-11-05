from functools import lru_cache

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Configuracao(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = Field(alias="DATABASE_URL")
    migracao_database_url: str | None = Field(default=None, alias="MIGRACAO_DATABASE_URL")
    jwt_secret: str = Field(min_length=32, alias="JWT_SECRET")
    jwt_issuer: str = Field(default="gestor-projetos", alias="JWT_ISSUER")
    jwt_audience: str = Field(default="gestor-projetos-frontend", alias="JWT_AUDIENCE")
    cors_origins: str = Field(default="http://localhost:8000", alias="CORS_ORIGINS")
    cookie_secure: bool = Field(default=False, alias="COOKIE_SECURE")

    @field_validator("database_url", "migracao_database_url")
    @classmethod
    def validar_postgres(cls, valor: str | None) -> str | None:
        if valor is None:
            return valor
        if not valor.startswith(("postgresql+psycopg://", "postgresql://")):
            raise ValueError("DATABASE_URL deve apontar para PostgreSQL (não SQLite)")
        return valor

    @property
    def origens_permitidas(self) -> list[str]:
        return [origem.strip() for origem in self.cors_origins.split(",") if origem.strip()]


@lru_cache
def configuracao() -> Configuracao:
    return Configuracao()
