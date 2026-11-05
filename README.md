# ProjectHub — FastAPI + Supabase + Vercel

Versão **monolítica**, no mesmo padrão operacional do FinControl: um único servidor FastAPI serve a interface HTML/CSS/JavaScript e a API. O acesso local é feito pela **porta 8000**; não há Next.js, Node.js, `npm` nem um segundo serviço web.

## Organização

```text
ProjectHub-FastAPI/
├── main.py                       # entrada FastAPI: uvicorn main:app
├── app/
│   ├── main.py                   # rotas /, /health/ready, /docs e arquivos estáticos
│   ├── static/
│   │   ├── index.html            # tela do sistema
│   │   ├── app.css               # design responsivo
│   │   └── app.js                # login, projetos, versões e Kanban
│   ├── api/
│   │   ├── sessao_web.py         # cookies HttpOnly + desafio TOTP
│   │   └── v1/                  # endpoints de autenticação, projetos, versões e tarefas
│   ├── core/                     # config, database e security
│   ├── models/                   # SQLAlchemy, nomes em português
│   ├── schemas/                  # Pydantic v2
│   └── services/                 # progresso, MFA e ordenação
├── alembic/                      # migrações versionadas
├── sql/001_inicial.sql           # SQL para banco novo (alternativa ao Alembic)
├── tests/
├── .env.example
├── requirements.txt
├── vercel.json
└── pyproject.toml
```

### O que foi preservado

- Cadastro/login com bcrypt e JWT (o JWT não fica acessível ao JavaScript do navegador).
- Google Authenticator: QR Code, chave Base32, ativação e segundo passo no login.
- CRUD completo de projetos, versões e tarefas com isolamento por usuário.
- Kanban com cinco colunas, arrastar/soltar no desktop e seletor de status no celular.
- Progresso calculado em tempo real: `0%`, `35%`, `75%`, `100%`.
- Banco PostgreSQL em português com índices, relacionamentos, RLS, triggers e Alembic.

## Rodar no WSL usando Supabase de TESTE, sem Docker

Pré-requisitos: Python **3.11+** (versão 3.12 validada), WSL, acesso ao projeto de testes do Supabase. **Não é necessário Docker nem Node.js**.

```bash
cd /opt/vercel/voltflare-gestor-projetos
# Extraia o ZIP em uma NOVA pasta, preservando o projeto anterior até testar.
cd ProjectHub-FastAPI

python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
nano .env
```

No Supabase de **TESTE**, clique em **Connect → Session pooler**. Copie o host IPv4 e o usuário `postgres.REFERENCIA_DO_PROJETO` com a porta **5432**. Preencha no `.env`:

```dotenv
DATABASE_URL=postgresql+psycopg://postgres.REFERENCIA_TESTE:SENHA_TESTE@HOST_POOLER_TESTE:5432/postgres?sslmode=require
MIGRACAO_DATABASE_URL=postgresql+psycopg://postgres.REFERENCIA_TESTE:SENHA_TESTE@HOST_POOLER_TESTE:5432/postgres?sslmode=require
JWT_SECRET=COLOQUE_UMA_CHAVE_ALEATORIA_COM_PELO_MENOS_32_CARACTERES
JWT_ISSUER=gestor-projetos
JWT_AUDIENCE=gestor-projetos-frontend
CORS_ORIGINS=http://localhost:8000
COOKIE_SECURE=false
```

Gere um JWT secret:

```bash
python3 -c 'import secrets; print(secrets.token_urlsafe(48))'
```

Se a senha tiver caracteres reservados (`@`, `#`, `%` etc.), faça URL-encoding antes de inserir na string de conexão.

Se você exportou variáveis antigas no shell, execute `unset DATABASE_URL MIGRACAO_DATABASE_URL` para o Python ler o `.env` atualizado.

Verifique **sem mostrar a senha**:

```bash
python -c "from app.core.config import configuracao; from sqlalchemy.engine import make_url; u=make_url(configuracao().database_url); print(u.host,u.port,u.database)"
```

Teste conexão:

```bash
python -c "from app.core.database import engine; from sqlalchemy import text; print(engine.connect().execute(text('SELECT 1')).scalar())"
```

Resultado esperado: `1`.

Em banco novo, execute a migração **apenas uma vez**. Em banco já migrado, Alembic aplica somente revisões pendentes:

```bash
alembic upgrade head
```

**Não** execute também o SQL `001_inicial.sql` no mesmo banco, pois ele cria as mesmas tabelas.

Inicie o sistema:

```bash
uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

| Endereço | Finalidade |
|---|---|
| <http://localhost:8000/> | Aplicação web completa |
| <http://localhost:8000/docs> | Swagger da API |
| <http://localhost:8000/health/ready> | Checagem de conexão ao Supabase |

### Testar manualmente

1. Cadastrar usuário e entrar.
2. Criar projeto e versão `v1.0.0`.
3. Criar tarefas em diferentes colunas.
4. Arrastar cards no desktop, ou alterar o status no seletor do celular.
5. Verificar percentual do projeto e da versão.
6. Configurar o Google Authenticator e confirmar o código.
7. Sair, aguardar **um novo código TOTP** e entrar novamente com 2FA.
8. Testar outro usuário e confirmar que não enxerga projetos do primeiro.

### Testes automatizados

```bash
pytest -q -m 'not postgres'
```

A suíte de integração PostgreSQL incluída no pacote original requer um banco descartável chamado `gestor_teste` e **não executa automaticamente** sobre um banco Supabase chamado `postgres`. Isso é intencional para proteger o projeto remoto. Não contorne essa proteção no banco de produção. Para homologação remota automatizada, devemos criar um mecanismo explícito de verificação do projeto Supabase de testes.

## Publicar na Vercel

Agora basta **um projeto Vercel** para o frontend e a API.

1. Importe o repositório GitHub e selecione a pasta desta aplicação como `Root Directory`, se estiver em um monorepo.
2. Use o framework **FastAPI** (`pyproject.toml` aponta a entrada `main:app`).
3. Configure ambientes separados:

   | Variável | Preview / teste | Production |
   |---|---|---|
   | `DATABASE_URL` | Supabase **Teste**, *Transaction pooler* porta `6543` | Supabase **Produção**, *Transaction pooler* porta `6543` |
   | `JWT_SECRET` | Chave de teste | Outra chave, independente |
   | `JWT_ISSUER` | `gestor-projetos` | `gestor-projetos` |
   | `JWT_AUDIENCE` | `gestor-projetos-frontend` | `gestor-projetos-frontend` |
   | `COOKIE_SECURE` | `true` | `true` |
   | `CORS_ORIGINS` | URL HTTPS do Preview | URL HTTPS de produção |

4. A migração continua sendo executada **separadamente**, via WSL/CI, com `MIGRACAO_DATABASE_URL` apontando explicitamente ao banco certo. Nunca execute migrations automaticamente na inicialização serverless.
5. Não envie `.env` nem senhas ao GitHub; não configure Supabase anon key no navegador — o backend fala diretamente com PostgreSQL.

Conforme orientação do Supabase, *Transaction pooler* porta 6543 atende funções serverless, enquanto o Session pooler 5432 funciona em redes IPv4 locais. O Psycopg neste projeto desabilita preparo automático de statements, requisito do pooler de transação.

## Segurança e pendências

As sessões de navegador utilizam cookies `HttpOnly`, `SameSite=Strict` e `Secure` em produção, protegidos por cabeçalho CSRF nas operações mutáveis. A API continua aceitando JWT Bearer para integrações externas. Cada recurso valida o titular por `usuario_id`.

Antes de publicar para acesso amplo: adicionar rate limiting distribuído a login/MFA/cadastro, recuperação segura do 2FA, testes de integração contra Supabase de teste com guarda rígida, logs/monitoramento e exercícios de backup/restauração.
