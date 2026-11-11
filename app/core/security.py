from datetime import datetime, timedelta, timezone
from uuid import UUID, uuid4

import bcrypt
import jwt
from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.config import configuracao
from app.core.database import obter_sessao
from app.models.usuario import Usuario


esquema_bearer = HTTPBearer(auto_error=False)
ALGORITMO = "HS256"
DURACAO_MFA_MINUTOS = 5
DURACAO_ACESSO_API_MINUTOS = 30
DURACAO_SESSAO_WEB_MINUTOS = 8 * 60


def gerar_hash(senha: str) -> str:
    if len(senha.encode("utf-8")) > 72:
        raise ValueError("A senha deve ter no máximo 72 bytes para bcrypt")
    return bcrypt.hashpw(senha.encode("utf-8"), bcrypt.gensalt(rounds=12)).decode("utf-8")


def verificar_senha(senha: str, senha_hash: str) -> bool:
    try:
        if len(senha.encode("utf-8")) > 72:
            return False
        return bcrypt.checkpw(senha.encode("utf-8"), senha_hash.encode("utf-8"))
    except (ValueError, TypeError):
        return False


def criar_token(usuario_id: UUID, escopo: str = "acesso") -> str:
    duracoes = {
        "acesso": DURACAO_ACESSO_API_MINUTOS,
        "mfa_pendente": DURACAO_MFA_MINUTOS,
        "sessao_web": DURACAO_SESSAO_WEB_MINUTOS,
    }
    if escopo not in duracoes:
        raise ValueError("Escopo inválido")
    agora = datetime.now(timezone.utc)
    expira = agora + timedelta(minutes=duracoes[escopo])
    cfg = configuracao()
    return jwt.encode(
        {
            "sub": str(usuario_id),
            "scope": escopo,
            "iss": cfg.jwt_issuer,
            "aud": cfg.jwt_audience,
            "iat": agora,
            "nbf": agora,
            "exp": expira,
            "jti": str(uuid4()),
        },
        cfg.jwt_secret,
        algorithm=ALGORITMO,
    )


def decodificar_token(token: str, escopo: str) -> UUID:
    cfg = configuracao()
    try:
        dados = jwt.decode(
            token,
            cfg.jwt_secret,
            algorithms=[ALGORITMO],
            issuer=cfg.jwt_issuer,
            audience=cfg.jwt_audience,
            options={"require": ["sub", "scope", "iss", "aud", "exp", "iat", "nbf", "jti"]},
        )
        if dados["scope"] != escopo:
            raise ValueError("Escopo não permitido")
        return UUID(dados["sub"])
    except (jwt.PyJWTError, ValueError, TypeError, KeyError) as erro:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token inválido ou expirado",
            headers={"WWW-Authenticate": "Bearer"},
        ) from erro


def usuario_atual(
    request: Request,
    credenciais: HTTPAuthorizationCredentials | None = Depends(esquema_bearer),
    sessao: Session = Depends(obter_sessao),
) -> Usuario:
    # O token de navegador (8 h) não pode ser reutilizado como Bearer de API.
    token = credenciais.credentials if credenciais else request.cookies.get("gp_acesso")
    if token is None:
        raise HTTPException(status_code=401, detail="Autenticação necessária")
    usuario_id = decodificar_token(token, "acesso" if credenciais else "sessao_web")
    usuario = sessao.get(Usuario, usuario_id)
    if usuario is None:
        raise HTTPException(status_code=401, detail="Usuário não encontrado")
    return usuario
