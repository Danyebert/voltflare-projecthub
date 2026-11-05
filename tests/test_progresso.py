from app.models.tarefa import SituacaoTarefa
from app.services.progresso import calcular_percentual


def test_progresso_vazio():
    assert calcular_percentual([]) == 0


def test_progresso_ponderado():
    assert calcular_percentual([
        SituacaoTarefa.pendente, SituacaoTarefa.a_fazer, SituacaoTarefa.em_andamento,
        SituacaoTarefa.em_revisao, SituacaoTarefa.concluido,
    ]) == 42


def test_progresso_finalizado():
    assert calcular_percentual([SituacaoTarefa.concluido] * 3) == 100
