from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class ProjetoCriar(BaseModel):
    nome: str = Field(min_length=1, max_length=150)
    descricao: str | None = Field(default=None, max_length=10000)


class ProjetoAtualizar(BaseModel):
    nome: str | None = Field(default=None, min_length=1, max_length=150)
    descricao: str | None = Field(default=None, max_length=10000)
    favorito: bool | None = None


class ProjetoSaida(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    usuario_id: UUID
    nome: str
    descricao: str | None
    favorito: bool = False
    criado_em: datetime
    atualizado_em: datetime
    progresso: float = 0
    total_tarefas: int = 0
    concluidas: int = 0
    total_versoes: int = 0
