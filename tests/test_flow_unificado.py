"""Contratos básicos do Flow Unificado sem depender de credenciais reais."""
from pathlib import Path
from uuid import uuid4

import pytest
from pydantic import ValidationError
from sqlalchemy.dialects.postgresql import dialect
from sqlalchemy.schema import CreateTable

from app.models.projeto import Projeto
from app.models.checklist_versao import ItemChecklistVersao
from app.schemas.projeto import ProjetoAtualizar, ProjetoSaida
from app.schemas.checklist_versao import ItemChecklistCriar, ItemChecklistAtualizar, ItemChecklistSaida

ROOT = Path(__file__).resolve().parents[1]


def test_favorito_pertence_ao_projeto_e_nao_a_sessao_local():
    assert Projeto.__table__.c.favorito.nullable is False
    assert 'favorito' in ProjetoSaida.model_fields
    assert ProjetoAtualizar(favorito=True).favorito is True
    assert ProjetoAtualizar(favorito=False).favorito is False


def test_checklist_tem_fk_cascata_para_versao():
    table = ItemChecklistVersao.__table__
    fk = next(iter(table.c.versao_id.foreign_keys))
    assert str(fk.column) == 'versoes.id'
    assert fk.ondelete == 'CASCADE'
    assert table.c.concluido.nullable is False
    assert table.c.texto.type.length == 180
    ddl = str(CreateTable(table).compile(dialect=dialect()))
    assert 'REFERENCES versoes (id) ON DELETE CASCADE' in ddl


def test_schema_checklist_limites_e_nulos():
    payload = ItemChecklistCriar(versao_id=uuid4(), texto='Revisar testes')
    assert payload.texto == 'Revisar testes'
    assert ItemChecklistAtualizar(concluido=True).concluido is True
    with pytest.raises(ValidationError):
        ItemChecklistCriar(versao_id=uuid4(), texto='x' * 181)
    with pytest.raises(ValidationError):
        ItemChecklistCriar(versao_id=uuid4(), texto='')
    assert {'id', 'versao_id', 'texto', 'concluido', 'ordem', 'criado_em'} <= set(ItemChecklistSaida.model_fields)


def test_api_checklist_tem_validacao_de_pertencimento_em_cada_rota():
    source = (ROOT/'app/api/v1/checklists_versoes.py').read_text()
    assert 'projeto_do_usuario(sessao, projeto_id, usuario)' in source
    assert 'versao_do_usuario(sessao, entrada.versao_id, usuario)' in source
    assert source.count('obter_item(sessao, item_id, usuario)') >= 2
    assert 'Projeto.usuario_id == usuario.id' in source
    assert "@roteador.get(''" in source
    assert "@roteador.patch('/{item_id}'" in source
    assert "@roteador.delete('/{item_id}'" in source


def test_migracao_flow_somente_cria_coluna_e_tabela():
    sql = (ROOT/'sql/006_flow_unificado.sql').read_text()
    assert 'ADD COLUMN IF NOT EXISTS favorito BOOLEAN NOT NULL DEFAULT FALSE' in sql
    assert 'CREATE TABLE IF NOT EXISTS public.itens_checklist_versao' in sql
    assert 'REFERENCES public.versoes(id) ON DELETE CASCADE' in sql
    assert 'DELETE FROM public.tarefas' not in sql
    assert 'DROP TABLE public.tarefas' not in sql
    alembic = (ROOT/'alembic/versions/0006_flow_unificado.py').read_text()
    assert "down_revision = '0005'" in alembic


def test_frontend_tem_modos_de_tema_e_quatro_etapas():
    js = (ROOT/'app/static/app.js').read_text()
    css = (ROOT/'app/static/app.css').read_text()
    assert 'projecthub_tema' in js
    assert "['light', 'dark', 'system']" in js
    assert 'prefers-color-scheme: dark' in js
    assert 'localStorage.setItem(THEME_KEY' in js
    assert 'themeSelect()' in js
    assert 'function renderOverview()' in js
    assert 'function renderVersions()' in js
    assert 'function renderBoard()' in js
    assert "{ id: 'pendente'" not in js
    assert 'data-checklist-toggle' in js
    assert 'data-action="toggle-favorite"' in js
    assert 'data-cards-scroll' in js
    assert 'html[data-theme="dark"]' in css


def test_mensagem_de_login_protecoes_preservadas():
    js = (ROOT/'app/static/app.js').read_text()
    assert 'Sessão assinada por 8 horas' in js
    assert "'X-CSRF-Token'" in js
    assert "credentials: 'same-origin'" in js
