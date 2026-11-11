"""Duração e segurança de cookies sem acessar PostgreSQL real."""

from types import SimpleNamespace
from uuid import uuid4

import jwt
import pytest
from fastapi import HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials
from fastapi.testclient import TestClient

from app.api import sessao_web
from app.core.config import configuracao
from app.core.database import obter_sessao
from app.core.security import (
    DURACAO_ACESSO_API_MINUTOS, DURACAO_MFA_MINUTOS, DURACAO_SESSAO_WEB_MINUTOS,
    criar_token, usuario_atual,
)
from app.main import app


def claims(token):
    config = configuracao()
    return jwt.decode(
        token, config.jwt_secret, algorithms=["HS256"],
        audience=config.jwt_audience, issuer=config.jwt_issuer,
    )


@pytest.mark.parametrize("escopo, minutos", [
    ("acesso", DURACAO_ACESSO_API_MINUTOS),
    ("mfa_pendente", DURACAO_MFA_MINUTOS),
    ("sessao_web", DURACAO_SESSAO_WEB_MINUTOS),
])
def test_prazos_dos_jwts_assinados(escopo, minutos):
    assert minutos == {"acesso": 30, "mfa_pendente": 5, "sessao_web": 480}[escopo]
    dados = claims(criar_token(uuid4(), escopo))
    assert dados["scope"] == escopo
    assert dados["exp"] - dados["iat"] == minutos * 60


def test_token_web_nao_e_aceito_como_bearer_de_api():
    usuario = SimpleNamespace(id=uuid4())
    sessao = SimpleNamespace(get=lambda _model, _id: usuario)
    token_web = criar_token(usuario.id, "sessao_web")
    token_api = criar_token(usuario.id, "acesso")

    request_web = Request({"type": "http", "headers": [(b"cookie", f"gp_acesso={token_web}".encode())]})
    request_sem_cookie = Request({"type": "http", "headers": []})
    assert usuario_atual(request_web, None, sessao) is usuario
    assert usuario_atual(request_sem_cookie, HTTPAuthorizationCredentials(scheme="Bearer", credentials=token_api), sessao) is usuario

    with pytest.raises(HTTPException) as exc:
        usuario_atual(request_sem_cookie, HTTPAuthorizationCredentials(scheme="Bearer", credentials=token_web), sessao)
    assert exc.value.status_code == 401
    with pytest.raises(HTTPException) as exc:
        usuario_atual(Request({"type": "http", "headers": [(b"cookie", f"gp_acesso={token_api}".encode())]}), None, sessao)
    assert exc.value.status_code == 401


@pytest.mark.parametrize("com_mfa", [False, True])
def test_login_e_mfa_geram_cookie_de_8h_somente_apos_autenticacao(monkeypatch, com_mfa):
    usuario = SimpleNamespace(id=uuid4(), senha_hash="hash-simulado", mfa_ativado=com_mfa, segredo_mfa="segredo-simulado")
    sessao = SimpleNamespace(scalar=lambda _consulta: usuario, get=lambda _modelo, _id: usuario, commit=lambda: None)
    monkeypatch.setattr(sessao_web, "verificar_senha", lambda senha, hash_salvo: senha == "senha-de-teste")
    monkeypatch.setattr(sessao_web, "configuracao", lambda: SimpleNamespace(cookie_secure=True))
    monkeypatch.setattr(sessao_web, "intervalo_codigo_valido", lambda *args: 123)
    monkeypatch.setattr(sessao_web, "consumir_intervalo", lambda *args: True)
    app.dependency_overrides[obter_sessao] = lambda: sessao
    try:
        with TestClient(app, base_url="https://testserver") as cliente:
            login = cliente.post("/sessao/entrar", json={"email": "teste@exemplo.com", "senha": "senha-de-teste"})
            assert login.status_code == 200, login.text
            if com_mfa:
                assert "gp_acesso" not in cliente.cookies
                assert claims(cliente.cookies["gp_mfa"])["exp"] - claims(cliente.cookies["gp_mfa"])["iat"] == 300
                csrf = cliente.cookies["gp_csrf"]
                validacao = cliente.post("/sessao/validar", json={"codigo": "123456"}, headers={"X-CSRF-Token": csrf})
                assert validacao.status_code == 200, validacao.text
                resposta_final = validacao
            else:
                resposta_final = login

            assert claims(cliente.cookies["gp_acesso"])["exp"] - claims(cliente.cookies["gp_acesso"])["iat"] == 28800
            cookies = resposta_final.headers.get_list("set-cookie")
            # A resposta também pode invalidar o cookie de uma sessão anterior.
            cookie_login = next(item for item in cookies if item.startswith("gp_acesso=") and "Max-Age=28800" in item)
            cookie_csrf = next(item for item in cookies if item.startswith("gp_csrf="))
            for cabecalho in (cookie_login, cookie_csrf):
                assert "Max-Age=28800" in cabecalho
                assert "SameSite=strict" in cabecalho
                assert "Secure" in cabecalho
            assert "HttpOnly" in cookie_login
            assert "HttpOnly" not in cookie_csrf  # JavaScript usa o CSRF como cabeçalho.
    finally:
        app.dependency_overrides.pop(obter_sessao, None)


def test_login_exibe_a_politica_de_sessao():
    html_js = TestClient(app).get("/static/app.js").text
    assert "Sessão assinada por 8 horas" in html_js
    assert "SameSite Strict" in html_js
