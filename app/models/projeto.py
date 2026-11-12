from datetime import datetime
from uuid import UUID, uuid4

from sqlalchemy import Boolean, DateTime, ForeignKey, Index, String, Text, func, text
from sqlalchemy.dialects.postgresql import UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base


class Projeto(Base):
    __tablename__ = "projetos"
    __table_args__ = (Index("ix_projetos_usuario_id", "usuario_id"),)

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4, server_default=text("gen_random_uuid()"))
    usuario_id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), ForeignKey("usuarios.id", ondelete="CASCADE"), nullable=False)
    nome: Mapped[str] = mapped_column(String(150), nullable=False)
    descricao: Mapped[str | None] = mapped_column(Text)
    favorito: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("false"), default=False)
    criado_em: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    atualizado_em: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)

    usuario: Mapped["Usuario"] = relationship(back_populates="projetos")
    versoes: Mapped[list["Versao"]] = relationship(back_populates="projeto", cascade="all, delete-orphan")
    tarefas: Mapped[list["Tarefa"]] = relationship(back_populates="projeto", cascade="all, delete-orphan")
