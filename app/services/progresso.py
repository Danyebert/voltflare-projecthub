from collections.abc import Iterable
from decimal import Decimal, ROUND_HALF_UP
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.tarefa import SituacaoTarefa, Tarefa


PESOS = {
    SituacaoTarefa.a_fazer: Decimal("10"),
    SituacaoTarefa.em_andamento: Decimal("40"),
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


def resumo_projetos(sessao: Session, projeto_ids: Iterable[UUID]) -> dict[UUID, dict]:
    """Consulta agrupada: evita buscas N+1 ao listar projetos no dashboard."""
    from app.models.versao import Versao

    ids = list(projeto_ids)
    if not ids:
        return {}
    dados = {id_: {"progresso": 0.0, "total_tarefas": 0, "concluidas": 0, "total_versoes": 0} for id_ in ids}
    contagens = {id_: {} for id_ in ids}
    for projeto_id, status, qtd in sessao.execute(
        select(Tarefa.projeto_id, Tarefa.status, func.count(Tarefa.id))
        .where(Tarefa.projeto_id.in_(ids))
        .group_by(Tarefa.projeto_id, Tarefa.status)
    ):
        if projeto_id not in dados:
            continue
        qtd = int(qtd)
        dados[projeto_id]["total_tarefas"] += qtd
        if status == SituacaoTarefa.concluido:
            dados[projeto_id]["concluidas"] += qtd
        contagens[projeto_id][status] = qtd
    for projeto_id, qtd in sessao.execute(
        select(Versao.projeto_id, func.count(Versao.id))
        .where(Versao.projeto_id.in_(ids))
        .group_by(Versao.projeto_id)
    ):
        if projeto_id in dados:
            dados[projeto_id]["total_versoes"] = int(qtd)
    for id_, contagem in contagens.items():
        total = dados[id_]["total_tarefas"]
        if total:
            media = sum(PESOS[situacao] * qtd for situacao, qtd in contagem.items()) / Decimal(total)
            dados[id_]["progresso"] = float(media.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))
    return dados
