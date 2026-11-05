"""Registra o que foi feito na conclusão de cada tarefa.

Revision ID: 0003
Revises: 0002
"""

from alembic import op


revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None


def upgrade():
    # Permite aplicar 0003 após o SQL avulso, preservando tarefas existentes.
    op.execute("ALTER TABLE tarefas ADD COLUMN IF NOT EXISTS resultado_entrega TEXT")
    op.execute("COMMENT ON COLUMN tarefas.resultado_entrega IS 'Resumo opcional do que foi realizado na conclusão da tarefa'")


def downgrade():
    # Atenção: a reversão remove os relatos já registrados.
    op.drop_column("tarefas", "resultado_entrega")
