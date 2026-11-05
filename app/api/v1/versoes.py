from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.v1.dependencias import projeto_do_usuario, versao_do_usuario
from app.core.database import obter_sessao
from app.core.security import usuario_atual
from app.models.projeto import Projeto
from app.models.usuario import Usuario
from app.models.versao import Versao
from app.schemas.versao import VersaoAtualizar, VersaoCriar, VersaoSaida
from app.services.progresso import progresso_versao


roteador = APIRouter(prefix="/versoes", tags=["Versões"])


def saida(sessao: Session, versao: Versao) -> VersaoSaida:
    return VersaoSaida.model_validate(versao).model_copy(update={"progresso": progresso_versao(sessao, versao.id)})


@roteador.get("", response_model=list[VersaoSaida])
def listar(
    projeto_id: UUID, usuario: Usuario = Depends(usuario_atual), sessao: Session = Depends(obter_sessao),
):
    projeto_do_usuario(sessao, projeto_id, usuario)
    versoes = sessao.scalars(
        select(Versao).where(Versao.projeto_id == projeto_id).order_by(Versao.criado_em.desc()).limit(100)
    ).all()
    return [saida(sessao, v) for v in versoes]


@roteador.post("", response_model=VersaoSaida, status_code=201)
def criar(entrada: VersaoCriar, usuario: Usuario = Depends(usuario_atual), sessao: Session = Depends(obter_sessao)):
    projeto_do_usuario(sessao, entrada.projeto_id, usuario)
    if not entrada.tag_versao.strip():
        raise HTTPException(422, "Tag da versão obrigatória")
    versao = Versao(**entrada.model_dump(exclude={"tag_versao"}), tag_versao=entrada.tag_versao.strip())
    sessao.add(versao)
    try:
        sessao.commit()
    except IntegrityError as erro:
        sessao.rollback()
        raise HTTPException(409, "Tag já utilizada neste projeto") from erro
    sessao.refresh(versao)
    return saida(sessao, versao)


@roteador.get("/{versao_id}", response_model=VersaoSaida)
def detalhar(versao_id: UUID, usuario: Usuario = Depends(usuario_atual), sessao: Session = Depends(obter_sessao)):
    return saida(sessao, versao_do_usuario(sessao, versao_id, usuario))


@roteador.patch("/{versao_id}", response_model=VersaoSaida)
def atualizar(
    versao_id: UUID, entrada: VersaoAtualizar, usuario: Usuario = Depends(usuario_atual),
    sessao: Session = Depends(obter_sessao),
):
    versao = versao_do_usuario(sessao, versao_id, usuario)
    for campo, valor in entrada.model_dump(exclude_unset=True).items():
        if campo in {"tag_versao", "status"} and valor is None:
            raise HTTPException(422, f"{campo} não pode ficar nulo")
        if campo == "tag_versao" and not valor.strip():
            raise HTTPException(422, "Tag obrigatória")
        setattr(versao, campo, valor.strip() if campo == "tag_versao" else valor)
    try:
        sessao.commit()
    except IntegrityError as erro:
        sessao.rollback()
        raise HTTPException(409, "Tag já utilizada neste projeto") from erro
    sessao.refresh(versao)
    return saida(sessao, versao)


@roteador.delete("/{versao_id}", status_code=204)
def excluir(versao_id: UUID, usuario: Usuario = Depends(usuario_atual), sessao: Session = Depends(obter_sessao)):
    versao = versao_do_usuario(sessao, versao_id, usuario)
    # A FK composta em PostgreSQL desvincula as tarefas da versão sem apagá-las.
    sessao.delete(versao)
    sessao.commit()
