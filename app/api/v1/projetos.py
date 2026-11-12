from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.v1.dependencias import projeto_do_usuario
from app.core.database import obter_sessao
from app.core.security import usuario_atual
from app.models.projeto import Projeto
from app.models.usuario import Usuario
from app.schemas.projeto import ProjetoAtualizar, ProjetoCriar, ProjetoSaida
from app.services.progresso import resumo_projetos


roteador = APIRouter(prefix="/projetos", tags=["Projetos"])


def saida(sessao: Session, projeto: Projeto) -> ProjetoSaida:
    return ProjetoSaida.model_validate(projeto).model_copy(update=resumo_projetos(sessao, [projeto.id])[projeto.id])


@roteador.get("", response_model=list[ProjetoSaida])
def listar(
    usuario: Usuario = Depends(usuario_atual), sessao: Session = Depends(obter_sessao),
):
    projetos = sessao.scalars(
        select(Projeto).where(Projeto.usuario_id == usuario.id).order_by(Projeto.criado_em.desc())
    ).all()
    resumos = resumo_projetos(sessao, [projeto.id for projeto in projetos])
    return [ProjetoSaida.model_validate(projeto).model_copy(update=resumos[projeto.id]) for projeto in projetos]


@roteador.post("", response_model=ProjetoSaida, status_code=201)
def criar(entrada: ProjetoCriar, usuario: Usuario = Depends(usuario_atual), sessao: Session = Depends(obter_sessao)):
    if not entrada.nome.strip():
        raise HTTPException(422, "Nome obrigatório")
    projeto = Projeto(usuario_id=usuario.id, nome=entrada.nome.strip(), descricao=entrada.descricao)
    sessao.add(projeto)
    sessao.commit()
    sessao.refresh(projeto)
    return saida(sessao, projeto)


@roteador.get("/{projeto_id}", response_model=ProjetoSaida)
def detalhar(projeto_id: UUID, usuario: Usuario = Depends(usuario_atual), sessao: Session = Depends(obter_sessao)):
    return saida(sessao, projeto_do_usuario(sessao, projeto_id, usuario))


@roteador.patch("/{projeto_id}", response_model=ProjetoSaida)
def atualizar(
    projeto_id: UUID, entrada: ProjetoAtualizar, usuario: Usuario = Depends(usuario_atual),
    sessao: Session = Depends(obter_sessao),
):
    projeto = projeto_do_usuario(sessao, projeto_id, usuario)
    for campo, valor in entrada.model_dump(exclude_unset=True).items():
        if campo == "favorito" and valor is None:
            raise HTTPException(422, "Favorito deve ser verdadeiro ou falso")
        if campo == "nome" and (valor is None or not valor.strip()):
            raise HTTPException(422, "Nome obrigatório")
        setattr(projeto, campo, valor.strip() if campo == "nome" else valor)
    sessao.commit()
    sessao.refresh(projeto)
    return saida(sessao, projeto)


@roteador.delete("/{projeto_id}", status_code=204)
def excluir(projeto_id: UUID, usuario: Usuario = Depends(usuario_atual), sessao: Session = Depends(obter_sessao)):
    projeto = projeto_do_usuario(sessao, projeto_id, usuario)
    sessao.delete(projeto)
    sessao.commit()
