from uuid import UUID

import bcrypt
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.database import obter_sessao
from app.core.security import criar_token, decodificar_token, gerar_hash, usuario_atual, verificar_senha
from app.models.usuario import Usuario
from app.schemas.autenticacao import (
    CadastroEntrada, CodigoMfaEntrada, LoginEntrada, LoginSaida, QrCodeSaida,
    TokenSaida, UsuarioSaida, ValidarMfaEntrada,
)
from app.services.mfa import consumir_intervalo, gerar_segredo_e_qr, intervalo_codigo_valido


roteador = APIRouter(prefix="/auth", tags=["Autenticação"])
HASH_FICTICIO = bcrypt.hashpw(b"senha-nao-existente", bcrypt.gensalt(rounds=12)).decode("ascii")


@roteador.post("/cadastro", response_model=UsuarioSaida, status_code=201)
def cadastrar(entrada: CadastroEntrada, sessao: Session = Depends(obter_sessao)):
    usuario = Usuario(
        nome=entrada.nome.strip(), email=str(entrada.email).lower(),
        senha_hash=gerar_hash(entrada.senha),
    )
    if not usuario.nome:
        raise HTTPException(422, "Nome obrigatório")
    sessao.add(usuario)
    try:
        sessao.commit()
    except IntegrityError as erro:
        sessao.rollback()
        raise HTTPException(409, "E-mail já cadastrado") from erro
    sessao.refresh(usuario)
    return usuario


@roteador.post("/login", response_model=LoginSaida)
def login(entrada: LoginEntrada, sessao: Session = Depends(obter_sessao)):
    usuario = sessao.scalar(select(Usuario).where(func.lower(Usuario.email) == str(entrada.email).lower()))
    valido = verificar_senha(entrada.senha, usuario.senha_hash if usuario else HASH_FICTICIO)
    if usuario is None or not valido:
        raise HTTPException(status_code=401, detail="Credenciais inválidas")
    if usuario.mfa_ativado:
        return LoginSaida(mfa_necessario=True, token_temporario=criar_token(usuario.id, "mfa_pendente"))
    return LoginSaida(mfa_necessario=False, token_acesso=criar_token(usuario.id))


@roteador.get("/me", response_model=UsuarioSaida)
def perfil(usuario: Usuario = Depends(usuario_atual)):
    return usuario


@roteador.post("/mfa/gerar", response_model=QrCodeSaida)
def gerar_mfa(usuario: Usuario = Depends(usuario_atual), sessao: Session = Depends(obter_sessao)):
    if usuario.mfa_ativado:
        raise HTTPException(409, "2FA já está ativo")
    segredo, qr = gerar_segredo_e_qr(usuario.email)
    usuario.segredo_mfa = segredo
    usuario.ultimo_intervalo_mfa = None
    sessao.commit()
    return QrCodeSaida(qr_code_data_uri=qr, segredo_base32=segredo)


@roteador.post("/mfa/ativar", response_model=UsuarioSaida)
def ativar_mfa(
    entrada: CodigoMfaEntrada,
    usuario: Usuario = Depends(usuario_atual),
    sessao: Session = Depends(obter_sessao),
):
    if usuario.mfa_ativado or not usuario.segredo_mfa:
        raise HTTPException(409, "Solicite um novo QR Code antes de ativar o 2FA")
    passo = intervalo_codigo_valido(usuario.segredo_mfa, entrada.codigo)
    if passo is None or not consumir_intervalo(sessao, usuario, passo):
        sessao.rollback()
        raise HTTPException(400, "Código inválido, reutilizado ou expirado")
    usuario.mfa_ativado = True
    sessao.commit()
    sessao.refresh(usuario)
    return usuario


@roteador.post("/mfa/validar", response_model=TokenSaida)
def validar_mfa(entrada: ValidarMfaEntrada, sessao: Session = Depends(obter_sessao)):
    usuario_id: UUID = decodificar_token(entrada.token_temporario, "mfa_pendente")
    usuario = sessao.get(Usuario, usuario_id)
    if not usuario or not usuario.mfa_ativado or not usuario.segredo_mfa:
        raise HTTPException(401, "2FA indisponível")
    passo = intervalo_codigo_valido(usuario.segredo_mfa, entrada.codigo)
    if passo is None or not consumir_intervalo(sessao, usuario, passo):
        sessao.rollback()
        raise HTTPException(401, "Código inválido, reutilizado ou expirado")
    sessao.commit()
    return TokenSaida(token_acesso=criar_token(usuario.id))
