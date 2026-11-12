from pathlib import Path
import secrets

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text

from app.api.v1 import autenticacao, projetos, tarefas, versoes, checklists_versoes
from app.api import sessao_web
from app.core.config import configuracao
from app.core.database import engine


app = FastAPI(title="Gestor de Projetos API", version="1.0.0", docs_url="/docs", redoc_url=None)
app.add_middleware(
    CORSMiddleware,
    allow_origins=configuracao().origens_permitidas,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PATCH", "DELETE"],
    allow_headers=["Authorization", "Content-Type"],
)

for roteador in (autenticacao.roteador, projetos.roteador, versoes.roteador, tarefas.roteador, checklists_versoes.roteador):
    app.include_router(roteador, prefix="/api/v1")

app.include_router(sessao_web.roteador)


@app.middleware("http")
async def proteger_mutacoes_com_cookie(request: Request, chamar_proximo):
    """Protege operações autenticadas por cookie contra CSRF."""
    if request.method in {"POST", "PATCH", "PUT", "DELETE"} and (
        request.cookies.get("gp_acesso") or request.cookies.get("gp_mfa")
    ):
        enviado = request.headers.get("x-csrf-token", "")
        esperado = request.cookies.get("gp_csrf", "")
        if not enviado or not esperado or not secrets.compare_digest(enviado, esperado):
            return JSONResponse({"detail": "Validação de segurança da sessão falhou"}, status_code=403)
    resposta = await chamar_proximo(request)
    if request.url.path in {"/", "/sessao/me"}:
        resposta.headers["Cache-Control"] = "no-store, private"
    return resposta


PASTA_STATIC = Path(__file__).resolve().parent / "static"
app.mount("/static", StaticFiles(directory=PASTA_STATIC), name="static")


@app.get("/", include_in_schema=False)
def pagina_inicial():
    return FileResponse(PASTA_STATIC / "index.html", media_type="text/html")


@app.get("/favicon.ico", include_in_schema=False)
def favicon():
    return Response(status_code=204)


@app.get("/health/ready", tags=["Saúde"])
def saude():
    try:
        with engine.connect() as conexao:
            conexao.execute(text("SELECT 1"))
    except Exception as erro:
        raise HTTPException(status_code=503, detail="Banco indisponível") from erro
    return {"status": "pronto"}
