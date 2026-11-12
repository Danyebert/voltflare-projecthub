"""Checklist de release com isolamento obrigatório por usuário."""
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.v1.dependencias import projeto_do_usuario, versao_do_usuario
from app.core.database import obter_sessao
from app.core.security import usuario_atual
from app.models.checklist_versao import ItemChecklistVersao
from app.models.projeto import Projeto
from app.models.usuario import Usuario
from app.models.versao import Versao
from app.schemas.checklist_versao import ItemChecklistAtualizar, ItemChecklistCriar, ItemChecklistSaida

roteador = APIRouter(prefix='/checklists-versoes', tags=['Checklist de lançamento'])


def obter_item(sessao: Session, item_id: UUID, usuario: Usuario) -> ItemChecklistVersao:
    item = sessao.scalar(
        select(ItemChecklistVersao)
        .join(Versao, Versao.id == ItemChecklistVersao.versao_id)
        .join(Projeto, Projeto.id == Versao.projeto_id)
        .where(ItemChecklistVersao.id == item_id, Projeto.usuario_id == usuario.id)
    )
    if item is None:
        raise HTTPException(404, 'Item de checklist não encontrado')
    return item


@roteador.get('', response_model=list[ItemChecklistSaida])
def listar(projeto_id: UUID, usuario: Usuario = Depends(usuario_atual), sessao: Session = Depends(obter_sessao)):
    projeto_do_usuario(sessao, projeto_id, usuario)
    return sessao.scalars(
        select(ItemChecklistVersao)
        .join(Versao, Versao.id == ItemChecklistVersao.versao_id)
        .where(Versao.projeto_id == projeto_id)
        .order_by(Versao.criado_em.desc(), ItemChecklistVersao.ordem, ItemChecklistVersao.criado_em)
        .limit(10000)
    ).all()


@roteador.post('', status_code=201, response_model=ItemChecklistSaida)
def criar(entrada: ItemChecklistCriar, usuario: Usuario = Depends(usuario_atual), sessao: Session = Depends(obter_sessao)):
    versao = versao_do_usuario(sessao, entrada.versao_id, usuario)
    # Serialização por versão evita ordens duplicadas em requisições simultâneas.
    sessao.query(Versao).filter(Versao.id == versao.id).with_for_update().one()
    qtd = sessao.scalar(select(func.count(ItemChecklistVersao.id)).where(ItemChecklistVersao.versao_id == versao.id)) or 0
    if qtd >= 100:
        raise HTTPException(422, 'Cada versão pode ter no máximo 100 itens')
    texto = entrada.texto.strip()
    if not texto:
        raise HTTPException(422, 'Texto do item é obrigatório')
    item = ItemChecklistVersao(versao_id=versao.id, texto=texto, ordem=qtd)
    sessao.add(item)
    sessao.commit()
    sessao.refresh(item)
    return item


@roteador.patch('/{item_id}', response_model=ItemChecklistSaida)
def atualizar(item_id: UUID, entrada: ItemChecklistAtualizar, usuario: Usuario = Depends(usuario_atual), sessao: Session = Depends(obter_sessao)):
    item = obter_item(sessao, item_id, usuario)
    changes = entrada.model_dump(exclude_unset=True)
    if not changes:
        raise HTTPException(422, 'Nenhum campo informado')
    if 'concluido' in changes:
        if changes['concluido'] is None:
            raise HTTPException(422, 'Concluído não pode ser nulo')
        item.concluido = changes['concluido']
    if 'texto' in changes:
        if changes['texto'] is None or not changes['texto'].strip():
            raise HTTPException(422, 'Texto do item é obrigatório')
        item.texto = changes['texto'].strip()
    sessao.commit()
    sessao.refresh(item)
    return item


@roteador.delete('/{item_id}', status_code=204)
def excluir(item_id: UUID, usuario: Usuario = Depends(usuario_atual), sessao: Session = Depends(obter_sessao)):
    item = obter_item(sessao, item_id, usuario)
    sessao.delete(item)
    sessao.commit()
