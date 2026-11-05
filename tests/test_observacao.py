"""Testes de contrato para o campo opcional, sem conexão a banco externo."""

from uuid import uuid4

import pytest
from pydantic import ValidationError

from app.models.tarefa import Tarefa
from app.schemas.tarefa import TarefaAtualizar, TarefaCriar


def test_observacao_opcional_na_criacao():
    entrada = TarefaCriar(projeto_id=uuid4(), titulo="Minha tarefa")
    assert entrada.observacao is None


def test_observacao_pode_ser_atualizada_ou_removida():
    assert TarefaAtualizar().model_dump(exclude_unset=True) == {}
    assert TarefaAtualizar(observacao="Anotação").model_dump(exclude_unset=True) == {"observacao": "Anotação"}
    assert TarefaAtualizar(observacao=None).model_dump(exclude_unset=True) == {"observacao": None}


def test_limite_da_observacao():
    with pytest.raises(ValidationError):
        TarefaCriar(projeto_id=uuid4(), titulo="Minha tarefa", observacao="x" * 20001)


def test_modelo_possui_coluna_texto_opcional():
    coluna = Tarefa.__table__.c.observacao
    assert coluna.nullable
    assert coluna.type.__class__.__name__ == "Text"
