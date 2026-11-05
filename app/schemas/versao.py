from datetime import date, datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from app.models.versao import SituacaoVersao


class VersaoCriar(BaseModel):
    projeto_id: UUID
    tag_versao: str = Field(min_length=1, max_length=50)
    status: SituacaoVersao = SituacaoVersao.planejada
    data_lancamento: date | None = None


class VersaoAtualizar(BaseModel):
    tag_versao: str | None = Field(default=None, min_length=1, max_length=50)
    status: SituacaoVersao | None = None
    data_lancamento: date | None = None


class VersaoSaida(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    projeto_id: UUID
    tag_versao: str
    status: SituacaoVersao
    data_lancamento: date | None
    criado_em: datetime
    atualizado_em: datetime
    progresso: float = 0
