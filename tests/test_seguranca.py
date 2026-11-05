from uuid import uuid4

import pyotp
import pytest
from fastapi import HTTPException

from app.core.security import criar_token, decodificar_token, gerar_hash, verificar_senha
from app.services.mfa import intervalo_codigo_valido
from app.services.mfa import gerar_segredo_e_qr


def test_senha_hash_bcrypt():
    senha = "SenhaComplexa!2026"
    hash_gerado = gerar_hash(senha)
    assert hash_gerado.startswith("$2b$")
    assert verificar_senha(senha, hash_gerado)
    assert not verificar_senha("senha-errada", hash_gerado)


def test_escopo_mfa_nao_serve_como_acesso():
    identidade = uuid4()
    token = criar_token(identidade, "mfa_pendente")
    assert decodificar_token(token, "mfa_pendente") == identidade
    with pytest.raises(HTTPException) as captura:
        decodificar_token(token, "acesso")
    assert captura.value.status_code == 401


def test_codigo_totp_valido_na_janela():
    segredo = pyotp.random_base32()
    instante = 1_700_000_000
    codigo = pyotp.TOTP(segredo).at(instante)
    assert intervalo_codigo_valido(segredo, codigo, instante) == instante // 30
    assert intervalo_codigo_valido(segredo, "abc123", instante) is None


def test_gerar_qr_code_google_authenticator():
    segredo, imagem = gerar_segredo_e_qr("usuario@exemplo.com")
    assert len(segredo) >= 32
    assert imagem.startswith("data:image/png;base64,iVBOR")
