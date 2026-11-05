from datetime import date, datetime
from enum import StrEnum
from uuid import UUID, uuid4

from sqlalchemy import Date, DateTime, Enum, ForeignKey, Index, String, UniqueConstraint, func, text
from sqlalchemy.dialects.postgresql import UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base


class SituacaoVersao(StrEnum):
    planejada = "planejada"
    em_desenvolvimento = "em_desenvolvimento"
    concluida = "concluida"


class Versao(Base):
    __tablename__ = "versoes"
    __table_args__ = (
        Index("ix_versoes_projeto_id", "projeto_id"),
        UniqueConstraint("projeto_id", "tag_versao", name="uq_versoes_projeto_tag"),
        UniqueConstraint("projeto_id", "id", name="uq_versoes_projeto_id"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4, server_default=text("gen_random_uuid()"))
    projeto_id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), ForeignKey("projetos.id", ondelete="CASCADE"), nullable=False)
    tag_versao: Mapped[str] = mapped_column(String(50), nullable=False)
    status: Mapped[SituacaoVersao] = mapped_column(
        Enum(SituacaoVersao, name="situacao_versao", values_callable=lambda cls: [i.value for i in cls], create_type=False),
        default=SituacaoVersao.planejada, nullable=False,
    )
    data_lancamento: Mapped[date | None] = mapped_column(Date)
    criado_em: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    atualizado_em: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)

    projeto: Mapped["Projeto"] = relationship(back_populates="versoes")
    tarefas: Mapped[list["Tarefa"]] = relationship(
        back_populates="versao", primaryjoin="Versao.id == foreign(Tarefa.versao_id)", overlaps="projeto,tarefas"
    )
