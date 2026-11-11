from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from app.models.tarefa import SituacaoTarefa, TipoTarefa


class TarefaCriar(BaseModel):
    projeto_id: UUID
    versao_id: UUID | None = None
    titulo: str = Field(min_length=1, max_length=200)
    tipo_tarefa: TipoTarefa = TipoTarefa.outros
    descricao: str | None = Field(default=None, max_length=20000)
    observacao: str | None = Field(default=None, max_length=20000)
    resultado_entrega: str | None = Field(default=None, max_length=20000)
    status: SituacaoTarefa = SituacaoTarefa.a_fazer


class TarefaAtualizar(BaseModel):
    versao_id: UUID | None = None
    titulo: str | None = Field(default=None, min_length=1, max_length=200)
    tipo_tarefa: TipoTarefa | None = None
    descricao: str | None = Field(default=None, max_length=20000)
    observacao: str | None = Field(default=None, max_length=20000)
    resultado_entrega: str | None = Field(default=None, max_length=20000)
    status: SituacaoTarefa | None = None


class TarefaMover(BaseModel):
    status: SituacaoTarefa
    ordem: int = Field(ge=0, le=100000)
    resultado_entrega: str | None = Field(default=None, max_length=20000)


class TarefaSaida(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    projeto_id: UUID
    versao_id: UUID | None
    titulo: str
    tipo_tarefa: TipoTarefa
    descricao: str | None
    observacao: str | None
    resultado_entrega: str | None
    status: SituacaoTarefa
    ordem: int
    criado_em: datetime
    atualizado_em: datetime
