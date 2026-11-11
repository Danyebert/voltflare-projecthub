"""Contrato da classificação das tarefas sem conexão com o banco real."""

from types import SimpleNamespace
from unittest.mock import Mock
from uuid import uuid4

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.api.v1 import tarefas as rotas_tarefas
from app.main import app
from app.models.tarefa import Tarefa, TipoTarefa
from app.schemas.tarefa import TarefaAtualizar, TarefaCriar


def test_tipo_padrao_preserva_compatibilidade_com_clientes_antigos():
    entrada = TarefaCriar(projeto_id=uuid4(), titulo="Tarefa já existente")
    assert entrada.tipo_tarefa == TipoTarefa.outros
    coluna = Tarefa.__table__.c.tipo_tarefa
    assert coluna.nullable is False
    assert coluna.type.length == 32
    assert coluna.server_default.arg.text == "'outros'"


@pytest.mark.parametrize("tipo", [item.value for item in TipoTarefa])
def test_todos_os_tipos_podem_ser_criados_e_editados(tipo):
    entrada = TarefaCriar(projeto_id=uuid4(), titulo="Demanda", tipo_tarefa=tipo)
    atualizacao = TarefaAtualizar(tipo_tarefa=tipo)
    assert entrada.tipo_tarefa.value == tipo
    assert atualizacao.model_dump(exclude_unset=True)["tipo_tarefa"] == tipo


def test_tipo_invalido_e_rejeitado():
    with pytest.raises(ValidationError):
        TarefaCriar(projeto_id=uuid4(), titulo="Demanda", tipo_tarefa="tipo_inexistente")
    with pytest.raises(ValidationError):
        TarefaAtualizar(tipo_tarefa="tipo_inexistente")


def test_atualizacao_parcial_preserva_tipo_anterior():
    assert "tipo_tarefa" not in TarefaAtualizar(descricao="Nova descrição").model_dump(exclude_unset=True)


def test_rejeita_remover_tipo_por_patch(monkeypatch):
    tarefa = SimpleNamespace(projeto_id=uuid4(), tipo_tarefa="bug")
    sessao = SimpleNamespace(commit=Mock(), refresh=Mock())
    monkeypatch.setattr(rotas_tarefas, "tarefa_do_usuario", lambda *args: tarefa)
    monkeypatch.setattr(rotas_tarefas, "bloquear_projeto", lambda *args: None)

    with pytest.raises(HTTPException) as exc:
        rotas_tarefas.atualizar(uuid4(), TarefaAtualizar(tipo_tarefa=None), usuario=object(), sessao=sessao)
    assert exc.value.status_code == 422
    assert tarefa.tipo_tarefa == "bug"
    sessao.commit.assert_not_called()


def test_frontend_e_openapi_expoem_seletor_e_etiqueta_de_tipo():
    cliente = TestClient(app)
    schemas = cliente.get("/openapi.json").json()["components"]["schemas"]
    assert set(schemas["TipoTarefa"]["enum"]) == {tipo.value for tipo in TipoTarefa}
    for nome in ("TarefaCriar", "TarefaAtualizar", "TarefaSaida"):
        assert "tipo_tarefa" in schemas[nome]["properties"]

    script = cliente.get("/static/app.js").text
    estilo = cliente.get("/static/app.css").text
    assert 'name="tipo_tarefa" required' in script
    assert 'tipo_tarefa:values.tipo_tarefa' in script
    assert 'class="task-kind" style=' in script
    assert 'Criação de tela' in script
    assert 'Correção' in script
    assert '.task-kind{' in estilo
