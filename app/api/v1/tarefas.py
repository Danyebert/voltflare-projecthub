from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.v1.dependencias import projeto_do_usuario, tarefa_do_usuario, validar_versao_do_projeto
from app.core.database import obter_sessao
from app.core.security import usuario_atual
from app.models.tarefa import Tarefa
from app.models.usuario import Usuario
from app.schemas.tarefa import TarefaAtualizar, TarefaCriar, TarefaMover, TarefaSaida
from app.services.ordenacao import bloquear_projeto, mover, reorganizar_coluna


roteador = APIRouter(prefix="/tarefas", tags=["Tarefas / Kanban"])


@roteador.get("", response_model=list[TarefaSaida])
def listar(
    projeto_id: UUID, versao_id: UUID | None = None, somente_sem_versao: bool = False,
    usuario: Usuario = Depends(usuario_atual), sessao: Session = Depends(obter_sessao),
):
    projeto_do_usuario(sessao, projeto_id, usuario)
    consulta = select(Tarefa).where(Tarefa.projeto_id == projeto_id)
    if versao_id is not None:
        validar_versao_do_projeto(sessao, versao_id, projeto_id)
        consulta = consulta.where(Tarefa.versao_id == versao_id)
    elif somente_sem_versao:
        consulta = consulta.where(Tarefa.versao_id.is_(None))
    return sessao.scalars(consulta.order_by(Tarefa.status, Tarefa.ordem, Tarefa.criado_em).limit(1000)).all()


@roteador.post("", response_model=TarefaSaida, status_code=201)
def criar(entrada: TarefaCriar, usuario: Usuario = Depends(usuario_atual), sessao: Session = Depends(obter_sessao)):
    projeto_do_usuario(sessao, entrada.projeto_id, usuario)
    bloquear_projeto(sessao, entrada.projeto_id)
    validar_versao_do_projeto(sessao, entrada.versao_id, entrada.projeto_id)
    if not entrada.titulo.strip():
        raise HTTPException(422, "Título obrigatório")
    quantidade = len(reorganizar_coluna(sessao, entrada.projeto_id, entrada.status))
    tarefa = Tarefa(**entrada.model_dump(exclude={"titulo"}), titulo=entrada.titulo.strip(), ordem=quantidade)
    if tarefa.observacao is not None:
        tarefa.observacao = tarefa.observacao.strip() or None
    if tarefa.resultado_entrega is not None:
        tarefa.resultado_entrega = tarefa.resultado_entrega.strip() or None
    sessao.add(tarefa)
    sessao.commit()
    sessao.refresh(tarefa)
    return tarefa


@roteador.get("/{tarefa_id}", response_model=TarefaSaida)
def detalhar(tarefa_id: UUID, usuario: Usuario = Depends(usuario_atual), sessao: Session = Depends(obter_sessao)):
    return tarefa_do_usuario(sessao, tarefa_id, usuario)


@roteador.patch("/{tarefa_id}", response_model=TarefaSaida)
def atualizar(
    tarefa_id: UUID, entrada: TarefaAtualizar, usuario: Usuario = Depends(usuario_atual),
    sessao: Session = Depends(obter_sessao),
):
    tarefa = tarefa_do_usuario(sessao, tarefa_id, usuario)
    bloquear_projeto(sessao, tarefa.projeto_id)
    mudancas = entrada.model_dump(exclude_unset=True)
    if "versao_id" in mudancas:
        validar_versao_do_projeto(sessao, mudancas["versao_id"], tarefa.projeto_id)
    if "titulo" in mudancas and (mudancas["titulo"] is None or not mudancas["titulo"].strip()):
        raise HTTPException(422, "Título obrigatório")
    if "tipo_tarefa" in mudancas and mudancas["tipo_tarefa"] is None:
        raise HTTPException(422, "Tipo de tarefa obrigatório")
    if "status" in mudancas:
        if mudancas["status"] is None:
            raise HTTPException(422, "Status obrigatório")
        if mudancas["status"] != tarefa.status:
            destino = len(reorganizar_coluna(sessao, tarefa.projeto_id, mudancas["status"]))
            mover(sessao, tarefa, mudancas.pop("status"), destino)
    for campo, valor in mudancas.items():
        if campo == "titulo":
            valor = valor.strip()
        elif campo in {"observacao", "resultado_entrega"} and valor is not None:
            valor = valor.strip() or None
        setattr(tarefa, campo, valor)
    sessao.commit()
    sessao.refresh(tarefa)
    return tarefa


@roteador.patch("/{tarefa_id}/mover", response_model=TarefaSaida)
def mover_card(
    tarefa_id: UUID, entrada: TarefaMover, usuario: Usuario = Depends(usuario_atual),
    sessao: Session = Depends(obter_sessao),
):
    tarefa = tarefa_do_usuario(sessao, tarefa_id, usuario)
    bloquear_projeto(sessao, tarefa.projeto_id)
    mover(sessao, tarefa, entrada.status, entrada.ordem)
    # Apenas atualiza o relato quando enviado: outros movimentos não apagam a entrega.
    if "resultado_entrega" in entrada.model_fields_set:
        relato = entrada.resultado_entrega
        tarefa.resultado_entrega = (relato.strip() or None) if relato is not None else None
    sessao.commit()
    sessao.refresh(tarefa)
    return tarefa


@roteador.delete("/{tarefa_id}", status_code=204)
def excluir(tarefa_id: UUID, usuario: Usuario = Depends(usuario_atual), sessao: Session = Depends(obter_sessao)):
    tarefa = tarefa_do_usuario(sessao, tarefa_id, usuario)
    bloquear_projeto(sessao, tarefa.projeto_id)
    restantes = reorganizar_coluna(sessao, tarefa.projeto_id, tarefa.status, tarefa.id)
    sessao.delete(tarefa)
    for posicao, item in enumerate(restantes):
        item.ordem = posicao
    sessao.commit()
