from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.projeto import Projeto
from app.models.tarefa import SituacaoTarefa, Tarefa


def bloquear_projeto(sessao: Session, projeto_id) -> None:
    # Serializa alterações de cards por projeto, inclusive entre instâncias da API.
    sessao.execute(select(Projeto.id).where(Projeto.id == projeto_id).with_for_update()).scalar_one()


def reorganizar_coluna(sessao: Session, projeto_id, estado: SituacaoTarefa, excluir_id=None) -> list[Tarefa]:
    consulta = (
        select(Tarefa)
        .where(Tarefa.projeto_id == projeto_id, Tarefa.status == estado)
        .order_by(Tarefa.ordem, Tarefa.criado_em, Tarefa.id)
    )
    if excluir_id is not None:
        consulta = consulta.where(Tarefa.id != excluir_id)
    return list(sessao.scalars(consulta).all())


def mover(sessao: Session, tarefa: Tarefa, novo_estado: SituacaoTarefa, nova_ordem: int) -> None:
    origem = tarefa.status
    restantes_origem = reorganizar_coluna(sessao, tarefa.projeto_id, origem, tarefa.id)
    if origem == novo_estado:
        destino = restantes_origem
    else:
        destino = reorganizar_coluna(sessao, tarefa.projeto_id, novo_estado)

    tarefa.status = novo_estado
    destino.insert(min(nova_ordem, len(destino)), tarefa)
    for posicao, item in enumerate(destino):
        item.ordem = posicao
    if origem != novo_estado:
        for posicao, item in enumerate(restantes_origem):
            item.ordem = posicao
