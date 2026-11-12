"""Itens de verificação para publicação de uma versão."""
from datetime import datetime
from uuid import UUID, uuid4

from sqlalchemy import Boolean, DateTime, ForeignKey, Index, Integer, String, func, text
from sqlalchemy.dialects.postgresql import UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base


class ItemChecklistVersao(Base):
    __tablename__ = 'itens_checklist_versao'
    __table_args__ = (Index('ix_itens_checklist_versao_versao_ordem', 'versao_id', 'ordem'),)

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4, server_default=text('gen_random_uuid()'))
    versao_id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), ForeignKey('versoes.id', ondelete='CASCADE'), nullable=False)
    texto: Mapped[str] = mapped_column(String(180), nullable=False)
    concluido: Mapped[bool] = mapped_column(Boolean, server_default=text('false'), nullable=False, default=False)
    ordem: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('0'), default=0)
    criado_em: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
