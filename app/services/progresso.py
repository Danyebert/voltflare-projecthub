from collections.abc import Iterable
from decimal import Decimal, ROUND_HALF_UP
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.tarefa import SituacaoTarefa, Tarefa


PESOS = {
    SituacaoTarefa.pendente: Decimal("0"),
    SituacaoTarefa.a_fazer: Decimal("0"),
    SituacaoTarefa.em_andamento: Decimal("35"),
    SituacaoTarefa.em_revisao: Decimal("75"),
    SituacaoTarefa.concluido: Decimal("100"),
}


def calcular_percentual(status: Iterable[SituacaoTarefa]) -> float:
    """Média aritmética dos pesos. Lista vazia retorna 0%."""
    estados = list(status)
    if not estados:
        return 0.0
    media = sum((PESOS[item] for item in estados), Decimal("0")) / Decimal(len(estados))
    return float(media.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))


def progresso_projeto(sessao: Session, projeto_id: UUID) -> float:
    estados = sessao.scalars(select(Tarefa.status).where(Tarefa.projeto_id == projeto_id)).all()
    return calcular_percentual(estados)


def progresso_versao(sessao: Session, versao_id: UUID) -> float:
    estados = sessao.scalars(select(Tarefa.status).where(Tarefa.versao_id == versao_id)).all()
    return calcular_percentual(estados)
