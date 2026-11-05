"""Acrescenta observação opcional às tarefas sem alterar os registros existentes.

Revision ID: 0002
Revises: 0001
"""

from alembic import op


revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade():
    # Seguro se a coluna já tiver sido criada pelo SQL avulso na homologação.
    op.execute("ALTER TABLE tarefas ADD COLUMN IF NOT EXISTS observacao TEXT")
    op.execute("COMMENT ON COLUMN tarefas.observacao IS 'Anotações adicionais opcionais da tarefa'")


def downgrade():
    # Remove o conteúdo das observações; não execute em produção sem backup.
    op.drop_column("tarefas", "observacao")
