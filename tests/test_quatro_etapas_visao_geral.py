"""Regressões da visão geral e dos pesos, sem credenciais ou conexão de banco."""
from types import SimpleNamespace
from uuid import uuid4

import pytest
from pydantic import ValidationError

from app.models.tarefa import SituacaoTarefa
from app.schemas.projeto import ProjetoSaida
from app.schemas.tarefa import TarefaAtualizar, TarefaCriar, TarefaMover
from app.services.progresso import calcular_percentual, resumo_projetos


def test_quatro_estados_e_primeira_etapa_conta_progresso():
    assert [x.value for x in SituacaoTarefa] == [
        'a_fazer', 'em_andamento', 'em_revisao', 'concluido'
    ]
    assert calcular_percentual([SituacaoTarefa.a_fazer]) == 10.0
    assert calcular_percentual([SituacaoTarefa.em_andamento]) == 40.0
    assert calcular_percentual([SituacaoTarefa.em_revisao]) == 75.0
    assert calcular_percentual([SituacaoTarefa.concluido]) == 100.0


@pytest.mark.parametrize('schema,data', [
    (TarefaCriar, {'projeto_id': uuid4(), 'titulo': 'Nova', 'status': 'pendente'}),
    (TarefaAtualizar, {'status': 'pendente'}),
    (TarefaMover, {'status': 'pendente', 'ordem': 0}),
])
def test_pendente_nao_e_mais_aceito(schema, data):
    with pytest.raises(ValidationError):
        schema(**data)


def test_resumo_de_projetos_agrega_em_lote():
    p1, p2 = uuid4(), uuid4()
    fake = SimpleNamespace()
    chamadas = []
    resultados = [
        [(p1, SituacaoTarefa.a_fazer, 2), (p1, SituacaoTarefa.concluido, 1),
         (p2, SituacaoTarefa.em_revisao, 1)],
        [(p1, 2), (p2, 1)],
    ]
    def execute(consulta):
        chamadas.append(consulta)
        return resultados[len(chamadas)-1]
    fake.execute = execute
    dados = resumo_projetos(fake, [p1, p2])
    assert len(chamadas) == 2
    assert dados[p1] == {'total_tarefas': 3, 'concluidas': 1, 'total_versoes': 2, 'progresso': 40.0}
    assert dados[p2] == {'total_tarefas': 1, 'concluidas': 0, 'total_versoes': 1, 'progresso': 75.0}
    assert resumo_projetos(fake, []) == {}
    assert len(chamadas) == 2


def test_projeto_saida_admite_indicadores():
    names = set(ProjetoSaida.model_fields)
    assert {'progresso', 'total_tarefas', 'concluidas', 'total_versoes'} <= names


def test_frontend_tem_visao_geral_e_quatro_colunas():
    from pathlib import Path
    raiz = Path(__file__).resolve().parents[1]
    js = (raiz / 'app/static/app.js').read_text()
    css = (raiz / 'app/static/app.css').read_text()
    assert "view: 'overview'" in js
    assert 'function renderOverview()' in js
    assert 'function renderOverviewCards()' in js
    assert 'data-action="show-overview"' in js
    assert 'id="overview-search"' in js
    assert "{ id: 'pendente'" not in js
    assert "{ id: 'a_fazer'" in js
    assert 'repeat(4,minmax(235px,1fr))' in css
    assert '.overview-grid' in css
    assert 'data-cards-scroll=' in js


def test_migracao_converte_antes_de_remover_enum():
    from pathlib import Path
    sql = (Path(__file__).resolve().parents[1] / 'sql/005_quadro_quatro_etapas.sql').read_text()
    assert sql.index("SET status = 'a_fazer' WHERE status = 'pendente'") < sql.index('DROP TYPE public.situacao_tarefa_antiga')
