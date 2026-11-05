from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.projeto import Projeto
from app.models.tarefa import Tarefa
from app.models.usuario import Usuario
from app.models.versao import Versao


def projeto_do_usuario(sessao: Session, projeto_id: UUID, usuario: Usuario) -> Projeto:
    projeto = sessao.scalar(
        select(Projeto).where(Projeto.id == projeto_id, Projeto.usuario_id == usuario.id)
    )
    if projeto is None:
        raise HTTPException(404, "Projeto não encontrado")
    return projeto


def versao_do_usuario(sessao: Session, versao_id: UUID, usuario: Usuario) -> Versao:
    versao = sessao.scalar(
        select(Versao).join(Projeto).where(Versao.id == versao_id, Projeto.usuario_id == usuario.id)
    )
    if versao is None:
        raise HTTPException(404, "Versão não encontrada")
    return versao


def tarefa_do_usuario(sessao: Session, tarefa_id: UUID, usuario: Usuario) -> Tarefa:
    tarefa = sessao.scalar(
        select(Tarefa).join(Projeto).where(Tarefa.id == tarefa_id, Projeto.usuario_id == usuario.id)
    )
    if tarefa is None:
        raise HTTPException(404, "Tarefa não encontrada")
    return tarefa


def validar_versao_do_projeto(sessao: Session, versao_id: UUID | None, projeto_id: UUID) -> None:
    if versao_id is None:
        return
    existe = sessao.scalar(
        select(Versao.id).where(Versao.id == versao_id, Versao.projeto_id == projeto_id)
    )
    if existe is None:
        raise HTTPException(422, "A versão informada não pertence ao projeto")
