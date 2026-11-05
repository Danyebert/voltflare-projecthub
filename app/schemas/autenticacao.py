from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


class CadastroEntrada(BaseModel):
    nome: str = Field(min_length=2, max_length=150)
    email: EmailStr
    senha: str = Field(min_length=10, max_length=72)

    @field_validator("senha")
    @classmethod
    def validar_senha(cls, valor: str) -> str:
        if len(valor.encode("utf-8")) > 72:
            raise ValueError("A senha não pode ultrapassar 72 bytes")
        if not (any(c.isupper() for c in valor) and any(c.islower() for c in valor)
                and any(c.isdigit() for c in valor) and any(not c.isalnum() for c in valor)):
            raise ValueError("Use maiúscula, minúscula, número e caractere especial")
        return valor


class LoginEntrada(BaseModel):
    email: EmailStr
    senha: str


class CodigoMfaEntrada(BaseModel):
    codigo: str = Field(pattern=r"^[0-9]{6}$")


class ValidarMfaEntrada(CodigoMfaEntrada):
    token_temporario: str


class UsuarioSaida(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    nome: str
    email: EmailStr
    mfa_ativado: bool


class LoginSaida(BaseModel):
    mfa_necessario: bool
    token_acesso: str | None = None
    token_temporario: str | None = None


class TokenSaida(BaseModel):
    token_acesso: str


class QrCodeSaida(BaseModel):
    qr_code_data_uri: str
    segredo_base32: str
