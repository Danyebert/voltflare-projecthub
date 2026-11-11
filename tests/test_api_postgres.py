"""E2E da API em PostgreSQL real de teste. Nunca executa no banco de produção.

Execute via o comando documentado no README, após `alembic upgrade head`.
"""
import os
import time
from unittest.mock import patch
from uuid import uuid4

import pyotp
import pytest
from fastapi.testclient import TestClient
from sqlalchemy.engine import make_url


@pytest.mark.postgres
def test_fluxo_projetos_isolamento_e_mfa():
    url = os.environ.get("DATABASE_URL", "")
    if not url:
        pytest.skip("Teste de integração exige DATABASE_URL do PostgreSQL de teste")
    if make_url(url).database != "gestor_teste" or os.getenv("PERMITIR_TESTE_POSTGRES") != "SIM":
        pytest.skip("Banco explicitamente isolado gestor_teste é obrigatório")

    from app.main import app

    client = TestClient(app)
    nome_1 = f"usuario-{uuid4().hex[:8]}@exemplo.com"
    nome_2 = f"usuario-{uuid4().hex[:8]}@exemplo.com"
    senha = "SenhaSuperForte!2026"

    def cadastrar_e_entrar(email):
        assert client.post("/api/v1/auth/cadastro", json={"nome": "Usuário Teste", "email": email, "senha": senha}).status_code == 201
        login = client.post("/api/v1/auth/login", json={"email": email, "senha": senha})
        assert login.status_code == 200
        return {"Authorization": "Bearer " + login.json()["token_acesso"]}

    autorizado_1 = cadastrar_e_entrar(nome_1)
    autorizado_2 = cadastrar_e_entrar(nome_2)

    resposta = client.post("/api/v1/projetos", json={"nome": "Projeto de teste"}, headers=autorizado_1)
    assert resposta.status_code == 201, resposta.text
    projeto_id = resposta.json()["id"]
    assert client.get(f"/api/v1/projetos/{projeto_id}", headers=autorizado_2).status_code == 404

    resposta = client.post("/api/v1/versoes", json={"projeto_id": projeto_id, "tag_versao": "v1.0.0"}, headers=autorizado_1)
    assert resposta.status_code == 201, resposta.text
    versao_id = resposta.json()["id"]

    resposta = client.post("/api/v1/tarefas", json={"projeto_id": projeto_id, "versao_id": versao_id, "titulo": "Primeira entrega", "tipo_tarefa": "bug", "observacao": "  Aguardar confirmação  "}, headers=autorizado_1)
    assert resposta.status_code == 201, resposta.text
    assert resposta.json()["observacao"] == "Aguardar confirmação"
    assert resposta.json()["tipo_tarefa"] == "bug"
    tarefa_id = resposta.json()["id"]
    assert client.patch(f"/api/v1/tarefas/{tarefa_id}/mover", json={"status": "em_revisao", "ordem": 0}, headers=autorizado_2).status_code == 404

    limpa = client.patch(f"/api/v1/tarefas/{tarefa_id}", json={"observacao": None}, headers=autorizado_1)
    assert limpa.status_code == 200, limpa.text
    assert limpa.json()["observacao"] is None

    atualiza_tipo = client.patch(f"/api/v1/tarefas/{tarefa_id}", json={"tipo_tarefa": "correcao"}, headers=autorizado_1)
    assert atualiza_tipo.status_code == 200, atualiza_tipo.text
    assert atualiza_tipo.json()["tipo_tarefa"] == "correcao"
    assert client.get(f"/api/v1/tarefas/{tarefa_id}", headers=autorizado_1).json()["tipo_tarefa"] == "correcao"
    assert client.patch(f"/api/v1/tarefas/{tarefa_id}", json={"tipo_tarefa": "invalido"}, headers=autorizado_1).status_code == 422

    movida = client.patch(f"/api/v1/tarefas/{tarefa_id}/mover", json={"status": "em_revisao", "ordem": 0}, headers=autorizado_1)
    assert movida.status_code == 200, movida.text
    assert client.get(f"/api/v1/versoes/{versao_id}", headers=autorizado_1).json()["progresso"] == 75

    concluida = client.patch(f"/api/v1/tarefas/{tarefa_id}/mover", json={
        "status": "concluido", "ordem": 0,
        "resultado_entrega": "  Corrigido o fluxo de agendamento e validada a interface.  ",
    }, headers=autorizado_1)
    assert concluida.status_code == 200, concluida.text
    assert concluida.json()["resultado_entrega"] == "Corrigido o fluxo de agendamento e validada a interface."
    assert client.get(f"/api/v1/versoes/{versao_id}", headers=autorizado_1).json()["progresso"] == 100

    reaberta = client.patch(f"/api/v1/tarefas/{tarefa_id}/mover", json={
        "status": "em_revisao", "ordem": 0,
    }, headers=autorizado_1)
    assert reaberta.status_code == 200, reaberta.text
    assert reaberta.json()["resultado_entrega"] == concluida.json()["resultado_entrega"]

    geracao = client.post("/api/v1/auth/mfa/gerar", headers=autorizado_1)
    assert geracao.status_code == 200
    segredo = geracao.json()["segredo_base32"]
    assert geracao.json()["qr_code_data_uri"].startswith("data:image/png;base64,")
    ativacao = client.post("/api/v1/auth/mfa/ativar", json={"codigo": pyotp.TOTP(segredo).now()}, headers=autorizado_1)
    assert ativacao.status_code == 200, ativacao.text

    login_2fa = client.post("/api/v1/auth/login", json={"email": nome_1, "senha": senha})
    assert login_2fa.json()["mfa_necessario"] is True
    token = login_2fa.json()["token_temporario"]
    assert client.get("/api/v1/projetos", headers={"Authorization": "Bearer " + token}).status_code == 401

    # Não aguarda 30 s: simula explicitamente o próximo intervalo TOTP.
    proximo_instante = (int(time.time()) // 30 + 2) * 30
    codigo_proximo = pyotp.TOTP(segredo).at(proximo_instante)
    with patch("app.services.mfa.time.time", return_value=proximo_instante):
        assert client.post("/api/v1/auth/mfa/validar", json={"codigo": codigo_proximo, "token_temporario": token}).status_code == 200
        assert client.post("/api/v1/auth/mfa/validar", json={"codigo": codigo_proximo, "token_temporario": token}).status_code == 401
