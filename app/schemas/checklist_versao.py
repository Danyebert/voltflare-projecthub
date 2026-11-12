from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class ItemChecklistCriar(BaseModel):
    versao_id: UUID
    texto: str = Field(min_length=1, max_length=180)


class ItemChecklistAtualizar(BaseModel):
    concluido: bool | None = None
    texto: str | None = Field(default=None, min_length=1, max_length=180)


class ItemChecklistSaida(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    versao_id: UUID
    texto: str
    concluido: bool
    ordem: int
    criado_em: datetime
