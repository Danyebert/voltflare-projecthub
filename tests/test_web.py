"""Smoke tests da aplicação web integrada, sem banco nem credenciais reais."""

from fastapi.testclient import TestClient

from app.main import app


def test_home_serve_html():
    resposta = TestClient(app).get("/")
    assert resposta.status_code == 200
    assert "text/html" in resposta.headers["content-type"]
    assert b"ProjectHub" in resposta.content


def test_static_assets():
    cliente = TestClient(app)
    css = cliente.get("/static/app.css")
    script = cliente.get("/static/app.js")
    assert css.status_code == 200 and b".shell" in css.content
    assert script.status_code == 200 and b"bootstrap();" in script.content
    assert b"Observa" in script.content


def test_kanban_responsivo_cores_edicao_e_arraste():
    cliente = TestClient(app)
    css = cliente.get("/static/app.css").text
    script = cliente.get("/static/app.js").text

    assert ".cards{grid-template-columns:minmax(0,1fr)" in css
    assert ".task{width:100%;overflow:hidden" in css
    assert ".task-desc,.task-note{" in css
    assert 'class="task-edit"' in script
    assert 'data-action="edit-task"' in script
    assert "versionHues" in script
    assert "versionStyle(t.versao_id)" in script
    assert "versionStyle(v.id)" in script
    assert "is-drop-target" in script and ".column.is-drop-target" in css
    assert "clearDragState()" in script and "dragend" in script


def test_perfil_sem_cookie_retorna_401():
    resposta = TestClient(app).get("/sessao/me")
    assert resposta.status_code == 401


def test_mutacao_com_cookie_sem_token_csrf_retorna_403():
    cliente = TestClient(app)
    cliente.cookies.set("gp_acesso", "token-ficticio")
    resposta = cliente.post("/sessao/sair")
    assert resposta.status_code == 403


def test_openapi_continua_disponivel():
    resposta = TestClient(app).get("/openapi.json")
    assert resposta.status_code == 200
    assert "/api/v1/projetos" in resposta.json()["paths"]
    schemas = resposta.json()["components"]["schemas"]
    assert "observacao" in schemas["TarefaCriar"]["properties"]
    assert "observacao" not in schemas["TarefaCriar"].get("required", [])
    assert "observacao" in schemas["TarefaAtualizar"]["properties"]
