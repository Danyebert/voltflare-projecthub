"""Sessão de navegador segura, sem entregar JWT ao JavaScript.

Os endpoints /api/v1/* continuam aceitando Bearer para integração externa.
O navegador usa /sessao/* com cookies HttpOnly e token CSRF independente.
"""

import secrets

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import JSONResponse
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.v1.autenticacao import HASH_FICTICIO
from app.core.config import configuracao
from app.core.database import obter_sessao
from app.core.security import (
    DURACAO_MFA_MINUTOS, DURACAO_SESSAO_WEB_MINUTOS,
    criar_token, decodificar_token, usuario_atual, verificar_senha,
)
from app.models.usuario import Usuario
from app.schemas.autenticacao import CodigoMfaEntrada, LoginEntrada, UsuarioSaida
from app.services.mfa import consumir_intervalo, intervalo_codigo_valido


roteador = APIRouter(prefix="/sessao", tags=["Sessão do navegador"])


def definir_cookie(resposta: JSONResponse, nome: str, valor: str, minutos: int, *, http_only: bool = True):
    resposta.set_cookie(
        key=nome, value=valor, max_age=minutos * 60, httponly=http_only,
        secure=configuracao().cookie_secure, samesite="strict", path="/",
    )


@roteador.post("/entrar")
def entrar(entrada: LoginEntrada, sessao: Session = Depends(obter_sessao)):
    usuario = sessao.scalar(select(Usuario).where(func.lower(Usuario.email) == str(entrada.email).lower()))
    correto = verificar_senha(entrada.senha, usuario.senha_hash if usuario else HASH_FICTICIO)
    if usuario is None or not correto:
        raise HTTPException(401, "Credenciais inválidas")

    resposta = JSONResponse({"mfa_necessario": usuario.mfa_ativado})
    resposta.delete_cookie("gp_acesso", path="/")
    resposta.delete_cookie("gp_mfa", path="/")
    if usuario.mfa_ativado:
        definir_cookie(resposta, "gp_csrf", secrets.token_urlsafe(32), DURACAO_MFA_MINUTOS, http_only=False)
        definir_cookie(resposta, "gp_mfa", criar_token(usuario.id, "mfa_pendente"), DURACAO_MFA_MINUTOS)
    else:
        definir_cookie(resposta, "gp_csrf", secrets.token_urlsafe(32), DURACAO_SESSAO_WEB_MINUTOS, http_only=False)
        definir_cookie(resposta, "gp_acesso", criar_token(usuario.id, "sessao_web"), DURACAO_SESSAO_WEB_MINUTOS)
    resposta.headers["Cache-Control"] = "no-store, private"
    return resposta


@roteador.post("/validar")
def validar_2fa(entrada: CodigoMfaEntrada, request: Request, sessao: Session = Depends(obter_sessao)):
    token = request.cookies.get("gp_mfa")
    if not token:
        raise HTTPException(401, "Desafio MFA expirado. Entre novamente.")
    usuario_id = decodificar_token(token, "mfa_pendente")
    usuario = sessao.get(Usuario, usuario_id)
    if not usuario or not usuario.mfa_ativado or not usuario.segredo_mfa:
        raise HTTPException(401, "Autenticação em duas etapas indisponível")
    passo = intervalo_codigo_valido(usuario.segredo_mfa, entrada.codigo)
    if passo is None or not consumir_intervalo(sessao, usuario, passo):
        sessao.rollback()
        raise HTTPException(401, "Código inválido, utilizado ou expirado")
    sessao.commit()

    resposta = JSONResponse({"autenticado": True})
    resposta.delete_cookie("gp_mfa", path="/")
    definir_cookie(resposta, "gp_acesso", criar_token(usuario.id, "sessao_web"), DURACAO_SESSAO_WEB_MINUTOS)
    definir_cookie(resposta, "gp_csrf", secrets.token_urlsafe(32), DURACAO_SESSAO_WEB_MINUTOS, http_only=False)
    resposta.headers["Cache-Control"] = "no-store, private"
    return resposta


@roteador.get("/me", response_model=UsuarioSaida)
def obter_perfil(usuario: Usuario = Depends(usuario_atual)):
    return usuario


@roteador.post("/sair")
def sair():
    resposta = JSONResponse({"ok": True})
    for nome in ("gp_acesso", "gp_mfa", "gp_csrf"):
        resposta.delete_cookie(nome, path="/")
    resposta.headers["Cache-Control"] = "no-store, private"
    return resposta
