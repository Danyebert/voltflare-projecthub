from logging.config import fileConfig

from alembic import context
from sqlalchemy import create_engine, pool

from app.core.config import configuracao
from app.models import Base  # noqa: F401


config = context.config
if config.config_file_name:
    fileConfig(config.config_file_name)
target_metadata = Base.metadata


def executar_online():
    url = configuracao().migracao_database_url or configuracao().database_url
    url = url.replace("postgresql://", "postgresql+psycopg://", 1)
    engine_migracao = create_engine(url, poolclass=pool.NullPool, connect_args={"prepare_threshold": None})
    try:
        with engine_migracao.connect() as conexao:
            context.configure(connection=conexao, target_metadata=target_metadata, compare_type=True)
            with context.begin_transaction():
                context.run_migrations()
    finally:
        engine_migracao.dispose()


def executar_offline():
    context.configure(
        url=configuracao().migracao_database_url or configuracao().database_url, target_metadata=target_metadata,
        literal_binds=True, dialect_opts={"paramstyle": "named"},
    )
    with context.begin_transaction():
        context.run_migrations()


executar_offline() if context.is_offline_mode() else executar_online()
