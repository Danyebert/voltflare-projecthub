from app.models.tarefa import SituacaoTarefa
from app.services.progresso import calcular_percentual


def test_progresso_vazio():
    assert calcular_percentual([]) == 0


def test_progresso_inicia_na_etapa_a_fazer():
    assert calcular_percentual([SituacaoTarefa.a_fazer]) == 10


def test_progresso_ponderado_das_quatro_etapas():
    assert calcular_percentual([
        SituacaoTarefa.a_fazer, SituacaoTarefa.em_andamento,
        SituacaoTarefa.em_revisao, SituacaoTarefa.concluido,
    ]) == 56.25


def test_progresso_finalizado():
    assert calcular_percentual([SituacaoTarefa.concluido] * 3) == 100
