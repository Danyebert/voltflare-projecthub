"""Contrato do registro de conclusão, sem acesso a banco real."""

from types import SimpleNamespace
from unittest.mock import Mock
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.api.v1 import tarefas as rotas_tarefas
from app.main import app
from app.models.tarefa import Tarefa
from app.schemas.tarefa import TarefaAtualizar, TarefaCriar, TarefaMover


def test_resultado_entrega_e_opcional_na_criacao_e_atualizacao():
    entrada = TarefaCriar(projeto_id=uuid4(), titulo="Implementar recurso")
    assert entrada.resultado_entrega is None
    assert TarefaAtualizar().model_dump(exclude_unset=True) == {}
    assert TarefaAtualizar(resultado_entrega="Concluído").model_dump(exclude_unset=True) == {
        "resultado_entrega": "Concluído",
    }
    assert TarefaAtualizar(resultado_entrega=None).model_dump(exclude_unset=True) == {
        "resultado_entrega": None,
    }


def test_movimentacao_nao_apaga_relato_anterior_sem_envio_explicito():
    entrada = TarefaMover(status="em_revisao", ordem=0)
    assert "resultado_entrega" not in entrada.model_fields_set
    assert "resultado_entrega" not in entrada.model_dump(exclude_unset=True)


@pytest.mark.parametrize("classe, dados", [
    (TarefaCriar, {"projeto_id": uuid4(), "titulo": "Teste"}),
    (TarefaAtualizar, {}),
    (TarefaMover, {"status": "concluido", "ordem": 0}),
])
def test_limite_de_caracteres_do_relato(classe, dados):
    with pytest.raises(ValidationError):
        classe(**dados, resultado_entrega="x" * 20001)


def test_modelo_tem_coluna_texto_opcional():
    coluna = Tarefa.__table__.c.resultado_entrega
    assert coluna.nullable is True
    assert coluna.type.__class__.__name__ == "Text"


@pytest.mark.parametrize("relato, esperado", [
    ("  Ajustados os filtros e o layout.  ", "Ajustados os filtros e o layout."),
    ("   ", None),
    (None, None),
])
def test_movimento_concluido_salva_relato_apenas_quando_informado(monkeypatch, relato, esperado):
    tarefa = SimpleNamespace(projeto_id=uuid4(), status="em_revisao", resultado_entrega="Relato antigo", ordem=0)
    sessao = SimpleNamespace(commit=Mock(), refresh=Mock())
    monkeypatch.setattr(rotas_tarefas, "tarefa_do_usuario", lambda *args: tarefa)
    monkeypatch.setattr(rotas_tarefas, "bloquear_projeto", lambda *args: None)
    monkeypatch.setattr(rotas_tarefas, "mover", lambda _s, t, estado, _o: setattr(t, "status", estado))

    entrada = TarefaMover(status="concluido", ordem=0, resultado_entrega=relato)
    resposta = rotas_tarefas.mover_card(uuid4(), entrada, usuario=object(), sessao=sessao)
    assert resposta is tarefa
    assert tarefa.resultado_entrega == esperado
    assert tarefa.status == "concluido"
    sessao.commit.assert_called_once()


def test_reabrir_tarefa_preserva_relato(monkeypatch):
    tarefa = SimpleNamespace(projeto_id=uuid4(), status="concluido", resultado_entrega="Entrega validada", ordem=0)
    sessao = SimpleNamespace(commit=Mock(), refresh=Mock())
    monkeypatch.setattr(rotas_tarefas, "tarefa_do_usuario", lambda *args: tarefa)
    monkeypatch.setattr(rotas_tarefas, "bloquear_projeto", lambda *args: None)
    monkeypatch.setattr(rotas_tarefas, "mover", lambda _s, t, estado, _o: setattr(t, "status", estado))

    rotas_tarefas.mover_card(uuid4(), TarefaMover(status="em_andamento", ordem=0), usuario=object(), sessao=sessao)
    assert tarefa.resultado_entrega == "Entrega validada"


def test_api_e_frontend_expoem_conclusao():
    cliente = TestClient(app)
    schemas = cliente.get("/openapi.json").json()["components"]["schemas"]
    for nome in ("TarefaCriar", "TarefaAtualizar", "TarefaMover", "TarefaSaida"):
        assert "resultado_entrega" in schemas[nome]["properties"]
    assert "resultado_entrega" not in schemas["TarefaMover"].get("required", [])

    script = cliente.get("/static/app.js").text
    estilo = cliente.get("/static/app.css").text
    assert "Concluir tarefa" in script
    assert 'id="form-completion"' in script
    assert 't.status === \'concluido\' && t.resultado_entrega' in script
    assert 'form.id===\'form-completion\'' in script
    assert ".task-delivery" in estilo
