-- Aplicar UMA única vez somente no banco correto (idealmente pela migração 0005).
-- Aguarde janela de manutenção se a tabela possuir muitas tarefas.
BEGIN;
UPDATE public.tarefas SET status = 'a_fazer' WHERE status = 'pendente';
ALTER TYPE public.situacao_tarefa RENAME TO situacao_tarefa_antiga;
CREATE TYPE public.situacao_tarefa AS ENUM ('a_fazer', 'em_andamento', 'em_revisao', 'concluido');
ALTER TABLE public.tarefas ALTER COLUMN status DROP DEFAULT;
ALTER TABLE public.tarefas ALTER COLUMN status TYPE public.situacao_tarefa USING status::text::public.situacao_tarefa;
ALTER TABLE public.tarefas ALTER COLUMN status SET DEFAULT 'a_fazer'::public.situacao_tarefa;
DROP TYPE public.situacao_tarefa_antiga;
COMMENT ON TYPE public.situacao_tarefa IS 'Etapas do Kanban: a fazer, em andamento, em revisão e concluído';
COMMIT;
-- IMPORTANTE: não execute SQL e Alembic 0005 separadamente no mesmo banco.
