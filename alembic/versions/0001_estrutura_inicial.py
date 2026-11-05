"""Tabelas, enums, índices, comentários e triggers iniciais em português.

Revision ID: 0001
Revises:
"""
from pathlib import Path

import sqlparse
from alembic import op


revision = "0001"
down_revision = None
branch_labels = None
depends_on = None


def upgrade():
    fonte = Path(__file__).resolve().parents[2] / "sql" / "001_inicial.sql"
    sql = fonte.read_text(encoding="utf-8")
    conexao = op.get_bind()
    for comando in sqlparse.split(sql, strip_semicolon=True):
        if comando.strip().lstrip("- ").strip():
            conexao.exec_driver_sql(comando)


def downgrade():
    # Perda de dados: use downgrade apenas com backup e em ambiente controlado.
    op.execute("DROP TABLE IF EXISTS tarefas CASCADE")
    op.execute("DROP TABLE IF EXISTS versoes CASCADE")
    op.execute("DROP TABLE IF EXISTS projetos CASCADE")
    op.execute("DROP TABLE IF EXISTS usuarios CASCADE")
    op.execute("DROP FUNCTION IF EXISTS atualizar_data_modificacao() CASCADE")
    op.execute("DROP TYPE IF EXISTS situacao_tarefa")
    op.execute("DROP TYPE IF EXISTS situacao_versao")
