from datetime import datetime
from enum import StrEnum
from uuid import UUID, uuid4

from sqlalchemy import DateTime, Enum, ForeignKey, ForeignKeyConstraint, Index, Integer, String, Text, func, text
from sqlalchemy.dialects.postgresql import UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base


class SituacaoTarefa(StrEnum):
    pendente = "pendente"
    a_fazer = "a_fazer"
    em_andamento = "em_andamento"
    em_revisao = "em_revisao"
    concluido = "concluido"


class TipoTarefa(StrEnum):
    criacao_tela = "criacao_tela"
    nova_funcionalidade = "nova_funcionalidade"
    bug = "bug"
    correcao = "correcao"
    melhoria = "melhoria"
    refatoracao = "refatoracao"
    integracao = "integracao"
    teste = "teste"
    documentacao = "documentacao"
    outros = "outros"


class Tarefa(Base):
    __tablename__ = "tarefas"
    __table_args__ = (
        Index("ix_tarefas_projeto_status_ordem", "projeto_id", "status", "ordem"),
        Index("ix_tarefas_versao_id", "versao_id"),
        ForeignKeyConstraint(
            ["projeto_id", "versao_id"], ["versoes.projeto_id", "versoes.id"],
            name="fk_tarefas_versao_mesmo_projeto", ondelete="SET NULL (versao_id)",
        ),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4, server_default=text("gen_random_uuid()"))
    projeto_id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), ForeignKey("projetos.id", ondelete="CASCADE"), nullable=False)
    versao_id: Mapped[UUID | None] = mapped_column(PGUUID(as_uuid=True), nullable=True)
    titulo: Mapped[str] = mapped_column(String(200), nullable=False)
    tipo_tarefa: Mapped[str] = mapped_column(String(32), default=TipoTarefa.outros, server_default=text("'outros'"), nullable=False)
    descricao: Mapped[str | None] = mapped_column(Text)
    observacao: Mapped[str | None] = mapped_column(Text, nullable=True)
    resultado_entrega: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[SituacaoTarefa] = mapped_column(
        Enum(SituacaoTarefa, name="situacao_tarefa", values_callable=lambda cls: [i.value for i in cls], create_type=False),
        default=SituacaoTarefa.a_fazer, nullable=False,
    )
    ordem: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    criado_em: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    atualizado_em: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)

    projeto: Mapped["Projeto"] = relationship(back_populates="tarefas", overlaps="versao,tarefas")
    versao: Mapped["Versao | None"] = relationship(
        back_populates="tarefas", primaryjoin="foreign(Tarefa.versao_id) == Versao.id", overlaps="projeto,tarefas"
    )
