import base64
import io
import secrets
import time

import pyotp
import qrcode
from sqlalchemy import or_, update
from sqlalchemy.orm import Session

from app.models.usuario import Usuario


def gerar_segredo_e_qr(email: str) -> tuple[str, str]:
    segredo = pyotp.random_base32()
    uri = pyotp.TOTP(segredo).provisioning_uri(name=email, issuer_name="Gestor de Projetos")
    imagem = qrcode.make(uri)
    buffer = io.BytesIO()
    imagem.save(buffer, format="PNG")
    qr_data_uri = "data:image/png;base64," + base64.b64encode(buffer.getvalue()).decode("ascii")
    return segredo, qr_data_uri


def intervalo_codigo_valido(segredo: str, codigo: str, agora: int | None = None) -> int | None:
    """Retorna passo TOTP válido na janela +/-30s, sem reutilizar o mesmo código."""
    if len(codigo) != 6 or not codigo.isdecimal():
        return None
    passo_atual = (int(time.time()) if agora is None else agora) // 30
    totp = pyotp.TOTP(segredo)
    for passo in (passo_atual - 1, passo_atual, passo_atual + 1):
        if secrets.compare_digest(totp.at(passo * 30), codigo):
            return passo
    return None


def consumir_intervalo(sessao: Session, usuario: Usuario, passo: int) -> bool:
    """UPDATE atômico evita reaproveitar código simultaneamente em instâncias serverless."""
    resultado = sessao.execute(
        update(Usuario)
        .where(
            Usuario.id == usuario.id,
            or_(Usuario.ultimo_intervalo_mfa.is_(None), Usuario.ultimo_intervalo_mfa < passo),
        )
        .values(ultimo_intervalo_mfa=passo)
        .execution_options(synchronize_session=False)
    )
    return resultado.rowcount == 1
