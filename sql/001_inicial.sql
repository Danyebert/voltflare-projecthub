-- Gestor de Projetos | PostgreSQL 15+ / Supabase
-- Execute somente UMA vez em banco novo, ou use `alembic upgrade head`.
-- Todos os identificadores e comentários de objetos de negócio estão em português.

CREATE TYPE situacao_versao AS ENUM ('planejada', 'em_desenvolvimento', 'concluida');
CREATE TYPE situacao_tarefa AS ENUM ('pendente', 'a_fazer', 'em_andamento', 'em_revisao', 'concluido');

COMMENT ON TYPE situacao_versao IS 'Estado de planejamento e publicação de uma versão';
COMMENT ON TYPE situacao_tarefa IS 'Estado de execução de uma tarefa no Kanban';

CREATE TABLE usuarios (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nome VARCHAR(150) NOT NULL,
    email VARCHAR(255) NOT NULL,
    senha_hash VARCHAR(255) NOT NULL,
    segredo_mfa VARCHAR(64),
    mfa_ativado BOOLEAN NOT NULL DEFAULT FALSE,
    ultimo_intervalo_mfa BIGINT,
    criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
    atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT ck_usuarios_email_nao_vazio CHECK (length(btrim(email)) > 0),
    CONSTRAINT ck_usuarios_nome_nao_vazio CHECK (length(btrim(nome)) > 0)
);
CREATE UNIQUE INDEX uq_usuarios_email_minusculo ON usuarios (lower(email));

CREATE TABLE projetos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    nome VARCHAR(150) NOT NULL,
    descricao TEXT,
    criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
    atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT ck_projetos_nome_nao_vazio CHECK (length(btrim(nome)) > 0)
);
CREATE INDEX ix_projetos_usuario_id ON projetos(usuario_id);

CREATE TABLE versoes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    projeto_id UUID NOT NULL REFERENCES projetos(id) ON DELETE CASCADE,
    tag_versao VARCHAR(50) NOT NULL,
    status situacao_versao NOT NULL DEFAULT 'planejada',
    data_lancamento DATE,
    criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
    atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_versoes_projeto_tag UNIQUE(projeto_id, tag_versao),
    CONSTRAINT uq_versoes_projeto_id UNIQUE(projeto_id, id),
    CONSTRAINT ck_versoes_tag_nao_vazia CHECK (length(btrim(tag_versao)) > 0)
);
CREATE INDEX ix_versoes_projeto_id ON versoes(projeto_id);

CREATE TABLE tarefas (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    projeto_id UUID NOT NULL REFERENCES projetos(id) ON DELETE CASCADE,
    versao_id UUID,
    titulo VARCHAR(200) NOT NULL,
    descricao TEXT,
    status situacao_tarefa NOT NULL DEFAULT 'a_fazer',
    ordem INTEGER NOT NULL DEFAULT 0 CHECK (ordem >= 0),
    criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
    atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
    -- A FK composta impede associar uma tarefa à versão de outro projeto.
    CONSTRAINT fk_tarefas_versao_mesmo_projeto
        FOREIGN KEY (projeto_id, versao_id) REFERENCES versoes(projeto_id, id)
        ON DELETE SET NULL (versao_id),
    CONSTRAINT ck_tarefas_titulo_nao_vazio CHECK (length(btrim(titulo)) > 0)
);
CREATE INDEX ix_tarefas_projeto_status_ordem ON tarefas(projeto_id, status, ordem);
CREATE INDEX ix_tarefas_versao_id ON tarefas(versao_id);

COMMENT ON TABLE usuarios IS 'Contas locais autenticadas por senha e 2FA TOTP';
COMMENT ON COLUMN usuarios.id IS 'Identificador UUID do usuário';
COMMENT ON COLUMN usuarios.nome IS 'Nome de apresentação';
COMMENT ON COLUMN usuarios.email IS 'E-mail normalizado para minúsculas na aplicação';
COMMENT ON COLUMN usuarios.senha_hash IS 'Hash bcrypt da senha; jamais texto puro';
COMMENT ON COLUMN usuarios.segredo_mfa IS 'Segredo TOTP Base32; restringir acesso ao banco';
COMMENT ON COLUMN usuarios.mfa_ativado IS 'Indica confirmação do primeiro código TOTP';
COMMENT ON COLUMN usuarios.ultimo_intervalo_mfa IS 'Último passo TOTP consumido, evita reutilização';
COMMENT ON COLUMN usuarios.criado_em IS 'Data/hora de criação com fuso';
COMMENT ON COLUMN usuarios.atualizado_em IS 'Data/hora de última modificação com fuso';

COMMENT ON TABLE projetos IS 'Projetos privados pertencentes a um usuário';
COMMENT ON COLUMN projetos.id IS 'Identificador UUID do projeto';
COMMENT ON COLUMN projetos.usuario_id IS 'Titular do projeto';
COMMENT ON COLUMN projetos.nome IS 'Nome do projeto';
COMMENT ON COLUMN projetos.descricao IS 'Descrição opcional do projeto';
COMMENT ON COLUMN projetos.criado_em IS 'Data/hora de criação com fuso';
COMMENT ON COLUMN projetos.atualizado_em IS 'Data/hora de última modificação com fuso';

COMMENT ON TABLE versoes IS 'Marcos ou releases de um projeto';
COMMENT ON COLUMN versoes.id IS 'Identificador UUID da versão';
COMMENT ON COLUMN versoes.projeto_id IS 'Projeto pai';
COMMENT ON COLUMN versoes.tag_versao IS 'Identificação do release, por exemplo v1.2.0';
COMMENT ON COLUMN versoes.status IS 'Situação atual do release';
COMMENT ON COLUMN versoes.data_lancamento IS 'Data planejada ou efetiva de lançamento';
COMMENT ON COLUMN versoes.criado_em IS 'Data/hora de criação com fuso';
COMMENT ON COLUMN versoes.atualizado_em IS 'Data/hora de última modificação com fuso';

COMMENT ON TABLE tarefas IS 'Demandas de trabalho e cards Kanban';
COMMENT ON COLUMN tarefas.id IS 'Identificador UUID da tarefa';
COMMENT ON COLUMN tarefas.projeto_id IS 'Projeto ao qual pertence';
COMMENT ON COLUMN tarefas.versao_id IS 'Versão vinculada, opcional e do mesmo projeto';
COMMENT ON COLUMN tarefas.titulo IS 'Resumo da tarefa';
COMMENT ON COLUMN tarefas.descricao IS 'Detalhes da demanda';
COMMENT ON COLUMN tarefas.status IS 'Coluna atual do Kanban';
COMMENT ON COLUMN tarefas.ordem IS 'Posição do card em sua coluna, começando em zero';
COMMENT ON COLUMN tarefas.criado_em IS 'Data/hora de criação com fuso';
COMMENT ON COLUMN tarefas.atualizado_em IS 'Data/hora de última modificação com fuso';

CREATE FUNCTION atualizar_data_modificacao() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
BEGIN
    NEW.atualizado_em = now();
    RETURN NEW;
END;
$$;
COMMENT ON FUNCTION atualizar_data_modificacao() IS 'Atualiza o carimbo de modificação automaticamente';

CREATE TRIGGER tr_usuarios_atualizacao BEFORE UPDATE ON usuarios
FOR EACH ROW EXECUTE FUNCTION atualizar_data_modificacao();
CREATE TRIGGER tr_projetos_atualizacao BEFORE UPDATE ON projetos
FOR EACH ROW EXECUTE FUNCTION atualizar_data_modificacao();
CREATE TRIGGER tr_versoes_atualizacao BEFORE UPDATE ON versoes
FOR EACH ROW EXECUTE FUNCTION atualizar_data_modificacao();
CREATE TRIGGER tr_tarefas_atualizacao BEFORE UPDATE ON tarefas
FOR EACH ROW EXECUTE FUNCTION atualizar_data_modificacao();

-- A API é a camada de acesso: ela verifica o dono de cada projeto.
-- Não exponha estas tabelas pelo PostgREST usando a chave pública/anon.
-- A defesa adicional de RLS impede acesso pela API de dados do Supabase.
ALTER TABLE usuarios ENABLE ROW LEVEL SECURITY;
ALTER TABLE projetos ENABLE ROW LEVEL SECURITY;
ALTER TABLE versoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE tarefas ENABLE ROW LEVEL SECURITY;
-- Sem policies para os papéis anon/authenticated: acesso negado por padrão.
-- O backend deve usar credenciais PostgreSQL restritas, nunca service_role no navegador.
