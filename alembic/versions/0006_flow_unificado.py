"""Flow: projetos favoritos e checklist de lançamento persistido.

Revision ID: 0006
Revises: 0005
"""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = '0006'
down_revision = '0005'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('projetos', sa.Column('favorito', sa.Boolean(), server_default=sa.text('false'), nullable=False))
    op.create_table(
        'itens_checklist_versao',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text('gen_random_uuid()')),
        sa.Column('versao_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('versoes.id', ondelete='CASCADE'), nullable=False),
        sa.Column('texto', sa.String(length=180), nullable=False),
        sa.Column('concluido', sa.Boolean(), server_default=sa.text('false'), nullable=False),
        sa.Column('ordem', sa.Integer(), server_default=sa.text('0'), nullable=False),
        sa.Column('criado_em', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    )
    op.create_index('ix_itens_checklist_versao_versao_ordem', 'itens_checklist_versao', ['versao_id', 'ordem'])
    op.execute("COMMENT ON COLUMN public.projetos.favorito IS 'Projeto destacado pelo proprietário no workspace'")
    op.execute("COMMENT ON TABLE public.itens_checklist_versao IS 'Verificações de lançamento por versão do projeto'")
    op.execute("COMMENT ON COLUMN public.itens_checklist_versao.texto IS 'Descrição da verificação a ser realizada'")


def downgrade():
    op.drop_index('ix_itens_checklist_versao_versao_ordem', table_name='itens_checklist_versao')
    op.drop_table('itens_checklist_versao')
    op.drop_column('projetos', 'favorito')
