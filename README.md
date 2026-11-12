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
├── sql/002_observacao_tarefas.sql # SQL avulso para bancos já existentes
├── sql/003_resultado_entrega_tarefas.sql # SQL avulso do relato de conclusão
├── sql/004_tipo_tarefa.sql        # SQL avulso da classificação de tarefas
├── tests/
├── .env.example
├── requirements.txt
└── vercel.json
```

### O que foi preservado

- Cadastro/login com bcrypt e JWT (o JWT não fica acessível ao JavaScript do navegador).
- Sessão web assinada por 8 horas (JWT de escopo exclusivo em cookie `HttpOnly`/`SameSite=Strict`, com `Secure` em produção); o desafio 2FA continua limitado a 5 minutos.
- Google Authenticator: QR Code, chave Base32, ativação e segundo passo no login.
- CRUD completo de projetos, versões e tarefas com isolamento por usuário.
- Kanban com cinco colunas, arrastar/soltar no desktop e seletor de status no celular.
- Campo **Observação (opcional)** nas tarefas, além da descrição, exibido no card quando preenchido.
- Relato opcional **O que foi feito** ao concluir uma tarefa; destaque no card concluído e edição posterior.
- Seletor **Tipo de tarefa** (criação de tela, funcionalidade, bug, correção, melhoria, refatoração, integração, teste, documentação e outros), com etiqueta colorida no card e edição posterior.
- Progresso calculado em tempo real: `10%` (A fazer), `40%` (Em andamento), `75%` (Em revisão), `100%` (Concluído).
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

### Atualização 0002 — observação das tarefas

O campo `tarefas.observacao` é opcional (`TEXT NULL`) e preserva todas as tarefas existentes.

Se o banco já usa migrações Alembic, execute somente as revisões pendentes:

```bash
alembic upgrade head
```

Se as tabelas iniciais foram criadas **manualmente**, e o banco ainda não possui
`alembic_version`, não execute `alembic upgrade head` diretamente: a revisão
0001 tentaria recriar as tabelas. Para a alteração de observação, abra o SQL
Editor do Supabase **correto** (teste ou produção) e execute o conteúdo de
`sql/002_observacao_tarefas.sql`. Repita nos dois bancos, sempre conferindo
em qual projeto do Supabase você está trabalhando. O SQL é idempotente.

Num banco gerenciado por Alembic, se o SQL avulso já foi aplicado, a migração
0002 tolera a coluna existente. Nunca rode `alembic downgrade` em produção:
a reversão de 0002 apagaria as observações salvas.

### Atualização 0003 — resultado das tarefas concluídas

A coluna `tarefas.resultado_entrega` (`TEXT NULL`) permite registrar o que foi
efetivamente realizado. O texto não é obrigatório e não é apagado se a tarefa
voltar a outra coluna; poderá ser atualizado ou removido ao editar a conclusão.
Ao arrastar/selecionar **Concluído**, o sistema abre um formulário opcional de
registro, enquanto a edição normal da tarefa oferece o mesmo campo quando a
coluna selecionada é **Concluído**.

- **Banco que já usa Alembic:** execute `alembic upgrade head` (aplica as revisões pendentes).
- **Banco criado manualmente pelo SQL Editor:** execute apenas `sql/003_resultado_entrega_tarefas.sql` no projeto Supabase correto. Não rode `alembic upgrade head` sem antes conciliar o histórico de migrações.

Confirme primeiro no Supabase de **TESTE**. Depois de testar a aplicação,
aplique a mesma mudança no banco de **PRODUÇÃO** antes de publicar o frontend.
O SQL é idempotente e preserva dados; não execute `downgrade` em produção.

### Atualização 0004 — tipo de tarefa

O formulário **Nova tarefa / Editar tarefa** tem agora o seletor obrigatório
**Tipo de tarefa**. O tipo aparece no card como etiqueta colorida, sem modificar
o esquema de cores das versões. A coluna `tarefas.tipo_tarefa` é `VARCHAR(32)
NOT NULL DEFAULT 'outros'`: todas as tarefas anteriores ficam com **Outros**,
preservando título, descrição, observação, status e versão. Você pode mudar o
tipo de qualquer tarefa usando **Editar**. Clientes antigos da API continuam
funcionando porque o backend também assume **Outros** quando o campo é omitido.

- **Banco gerenciado por Alembic:** execute `alembic upgrade head` no ambiente de **teste**.
- **Banco criado por SQL Editor, sem histórico Alembic:** execute somente `sql/004_tipo_tarefa.sql` no Supabase de **teste**. Não misture os dois processos.

Após testar a interface, aplique a mesma revisão no Supabase de produção
**antes** do deploy do frontend/backend na Vercel. O SQL é idempotente e não
apaga dados; não faça `downgrade` em produção.

### Sessão assinada por 8 horas

Após login e eventual verificação 2FA, o navegador recebe um JWT **assinado**
com validade fixa de **8 horas** em cookie de autenticação `gp_acesso`
(`HttpOnly`, `SameSite=Strict`, `Secure` se `COOKIE_SECURE=true`). O cookie
CSRF, separado e legível pelo JavaScript da mesma origem, também vence em 8 horas.
A senha continua armazenada somente como hash bcrypt; o JWT não é lido
pelo frontend. Não há renovação automática: mesmo com atividade, uma nova
autenticação será exigida ao término das 8 horas.

- Login com Google Authenticator: o desafio preliminar permanece válido por **5 minutos**. As 8 horas começam após a validação do código.
- Integrações Bearer (`/api/v1/auth/*`): continuam com JWT de **30 minutos**. Os dois tipos de token têm escopos diferentes e não são intercambiáveis.
- Após publicar esta mudança, as sessões existentes precisarão realizar login novamente, pois o novo token web usa outro escopo.
- Em produção na Vercel, mantenha `COOKIE_SECURE=true` e HTTPS obrigatório. No WSL via HTTP, mantenha `COOKIE_SECURE=false`.
- A alteração não envolve banco de dados: **nenhuma migration é necessária**.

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
3. Criar tarefas de tipos diferentes (Bug, Correção, Criação de tela etc.) e conferir as etiquetas coloridas. Editar o tipo e confirmar a alteração depois de atualizar a página. Testar tarefas antigas classificadas como **Outros**.
4. Criar tarefas em diferentes colunas, com e sem observação, e editar/remover a observação.
5. Arrastar cards no desktop, ou alterar o status no seletor do celular.
6. Mover para **Concluído**, preencher **O que foi feito** e confirmar que aparece no card; editar o registro e reabrir a tarefa para verificar que o texto foi preservado.
7. Verificar percentual do projeto e da versão.
8. Configurar o Google Authenticator e confirmar o código.
9. Sair, aguardar **um novo código TOTP** e entrar novamente com 2FA.
10. Testar outro usuário e confirmar que não enxerga projetos do primeiro.

### Testes automatizados

```bash
pytest -q -m 'not postgres'
```

A suíte de integração PostgreSQL incluída no pacote original requer um banco descartável chamado `gestor_teste` e **não executa automaticamente** sobre um banco Supabase chamado `postgres`. Isso é intencional para proteger o projeto remoto. Não contorne essa proteção no banco de produção. Para homologação remota automatizada, devemos criar um mecanismo explícito de verificação do projeto Supabase de testes.

## Publicar na Vercel

Agora basta **um projeto Vercel** para o frontend e a API.

1. Importe o repositório GitHub e selecione a pasta desta aplicação como `Root Directory`, se estiver em um monorepo.
2. Use o framework **FastAPI** (`main.py` na raiz exporta o objeto `app`; `requirements.txt` declara as dependências).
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

As sessões de navegador utilizam cookies `HttpOnly`, `SameSite=Strict` e `Secure` em produção, protegidos por cabeçalho CSRF nas operações mutáveis. O cookie de autenticação tem validade de 8 horas, sem renovação por atividade; a API Bearer mantém tokens de 30 minutos. Cada recurso valida o titular por `usuario_id`.

Antes de publicar para acesso amplo: adicionar rate limiting distribuído a login/MFA/cadastro, recuperação segura do 2FA, testes de integração contra Supabase de teste com guarda rígida, logs/monitoramento e exercícios de backup/restauração.


## Painel geral e quatro etapas (migração 0005)

- Na **Visão geral**, cada projeto do usuário aparece como card navegável com progresso,
  total de tarefas, concluídas e versões; os totais são agregados em duas consultas
  SQL agrupadas, sem consultas por projeto no dashboard.
- O Kanban agora usa somente `a_fazer`, `em_andamento`, `em_revisao`, `concluido`.
- Novos pesos: **10% / 40% / 75% / 100%** (média aritmética por tarefa).
- Todas as tarefas existentes em `pendente` passam a `a_fazer` na migração 0005.
  A migração troca o enum do PostgreSQL, sem excluir tarefas, versões ou projetos;
  a alteração requer bloqueio temporário da tabela.
- Antes da publicação, aplicar `alembic upgrade head` no Supabase de **teste**, validar,
  depois no de **produção**, com backup prévio. Não executar também o SQL manual
  se o banco já utiliza Alembic.
- Compatibilidade: clientes antigos que enviarem status `pendente` passam a receber
  HTTP 422. Atualize clientes de API antes do deploy em produção.
- Dashboard e Kanban possuem CSS responsivo, navegação independente e cards de projeto.

---

## Flow Unificado — interface 01+02+03+04 e tema Claro/Escuro/Sistema

Esta atualização do ProjectHub mantém o mesmo backend FastAPI, os cookies de sessão
HttpOnly/CSRF, o 2FA, os quatro estados do Kanban e os pesos de progresso atuais
(10/40/75/100). Não instala Next.js nem precisa de Docker.

### Mudanças visíveis

- Início: painel geral, indicadores reais da API, busca, ordenação, projetos favoritos e próximas demandas do projeto selecionado.
- Projetos: cards com percentuais, acesso ao quadro, filtro de favoritos e layout responsivo.
- Minhas tarefas: lista acessível com edição rápida e troca do projeto visualizado.
- Quadro Kanban: quatro colunas, drag-and-drop, seletor de estado acessível,
  cores por versão, tipos, observações e resumo do que foi feito. A rolagem
  mantém até três cards visíveis por coluna.
- Versões: roadmap, status, progresso, checklist persistido no Supabase e resumo
  de entregas montado a partir das tarefas concluídas com `resultado_entrega`.
- Conta e barra superior: seletor Claro/Escuro/Sistema, salvo no navegador em
  `localStorage` (`projecthub_tema`); Sistema reage à preferência do dispositivo.

### Migração 0006 no Supabase

Cria `projetos.favorito BOOLEAN NOT NULL DEFAULT FALSE` e a tabela
`itens_checklist_versao`, que usa FK `versoes.id ON DELETE CASCADE`.
Nenhum projeto, versão ou tarefa antiga é excluído durante a atualização.

**Preferência:** use Alembic para manter histórico consistente:

```bash
cd /opt/vercel/voltflare-gestor-projetos
source .venv/bin/activate
alembic current          # Deve informar 0005 antes do upgrade
alembic upgrade head    # Aplica a revisão 0006
alembic current          # Deve informar 0006
```

Confirme a URL de conexão do **Supabase de testes** antes do comando. Faça backup.
Se a base foi atualizada anteriormente apenas pelo SQL Editor e não possui
histórico de migrations consistente, use `sql/006_flow_unificado.sql` no banco
correto, **sem executar também** a revisão Alembic no mesmo banco.

### Testes no WSL

```bash
source .venv/bin/activate
node --check app/static/app.js
pytest -q -m "not postgres"
uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

Valide cadastro/login/2FA, temas, navegação, favoritos, tarefas, versões e o
checklist com o Supabase de testes. No primeiro carregamento de tela, o tema
segue o dispositivo; a escolha fica salva apenas nesse navegador.

**Publicação:** primeiro aplicar migration `0006` no Supabase de produção,
depois enviar o commit à branch `main` (aciona deploy na Vercel). Não colocar
`.env` no Git nem trocar URLs de teste e produção. A autenticação e cookies
continuam dependendo das variáveis atuais, inclusive `COOKIE_SECURE=true` em
produção.
