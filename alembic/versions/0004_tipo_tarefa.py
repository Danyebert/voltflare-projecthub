"""Classificação das tarefas por tipo, sem alterar tarefas existentes.

Revision ID: 0004
Revises: 0003
"""

from alembic import op


revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None


def upgrade():
    # DEFAULT preenche as tarefas já existentes e é usado por clientes antigos da API.
    # IF NOT EXISTS permite a adoção após aplicação manual no Supabase.
    op.execute("ALTER TABLE public.tarefas ADD COLUMN IF NOT EXISTS tipo_tarefa VARCHAR(32) NOT NULL DEFAULT 'outros'")
    op.execute("COMMENT ON COLUMN public.tarefas.tipo_tarefa IS 'Classificação da demanda: tela, bug, correção, melhoria e outras'")


def downgrade():
    # Atenção: a reversão descarta os tipos atribuídos às tarefas.
    op.drop_column("tarefas", "tipo_tarefa")
