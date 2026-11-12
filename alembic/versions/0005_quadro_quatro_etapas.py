"""Kanban com quatro etapas; migração de pendente para a_fazer sem perder tarefas.

Revision ID: 0005
Revises: 0004
"""
from alembic import op

revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None


def upgrade():
    # Atualiza todas as tarefas existentes antes de eliminar o valor do ENUM.
    op.execute("UPDATE public.tarefas SET status = 'a_fazer' WHERE status = 'pendente'")
    op.execute("ALTER TYPE public.situacao_tarefa RENAME TO situacao_tarefa_antiga")
    op.execute("CREATE TYPE public.situacao_tarefa AS ENUM ('a_fazer', 'em_andamento', 'em_revisao', 'concluido')")
    op.execute("ALTER TABLE public.tarefas ALTER COLUMN status DROP DEFAULT")
    op.execute("ALTER TABLE public.tarefas ALTER COLUMN status TYPE public.situacao_tarefa USING status::text::public.situacao_tarefa")
    op.execute("ALTER TABLE public.tarefas ALTER COLUMN status SET DEFAULT 'a_fazer'::public.situacao_tarefa")
    op.execute("DROP TYPE public.situacao_tarefa_antiga")
    op.execute("COMMENT ON TYPE public.situacao_tarefa IS 'Etapas do Kanban: a fazer, em andamento, em revisão e concluído'")


def downgrade():
    # Reintroduz o valor histórico, mas não retorna tarefas ao estado antigo.
    op.execute("ALTER TYPE public.situacao_tarefa RENAME TO situacao_tarefa_nova")
    op.execute("CREATE TYPE public.situacao_tarefa AS ENUM ('pendente', 'a_fazer', 'em_andamento', 'em_revisao', 'concluido')")
    op.execute("ALTER TABLE public.tarefas ALTER COLUMN status DROP DEFAULT")
    op.execute("ALTER TABLE public.tarefas ALTER COLUMN status TYPE public.situacao_tarefa USING status::text::public.situacao_tarefa")
    op.execute("ALTER TABLE public.tarefas ALTER COLUMN status SET DEFAULT 'a_fazer'::public.situacao_tarefa")
    op.execute("DROP TYPE public.situacao_tarefa_nova")
