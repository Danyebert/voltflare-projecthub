from collections.abc import Generator

from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import configuracao


url = configuracao().database_url.replace("postgresql://", "postgresql+psycopg://", 1)
# O pool é deliberadamente pequeno para a arquitetura serverless da Vercel.
engine = create_engine(
    url,
    pool_size=1,
    max_overflow=1,
    pool_pre_ping=True,
    pool_recycle=240,
    connect_args={"prepare_threshold": None},
)
SessaoLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


def obter_sessao() -> Generator[Session, None, None]:
    with SessaoLocal() as sessao:
        yield sessao
