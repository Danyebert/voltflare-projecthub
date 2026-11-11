-- Alternativa ao Alembic, quando o esquema é atualizado pelo SQL Editor do Supabase.
-- Execute somente no banco correto. Preserva todas as tarefas existentes.
-- Não há necessidade de executar este SQL se a migration 0004 foi aplicada.

ALTER TABLE public.tarefas
    ADD COLUMN IF NOT EXISTS tipo_tarefa VARCHAR(32) NOT NULL DEFAULT 'outros';

COMMENT ON COLUMN public.tarefas.tipo_tarefa
    IS 'Classificação da demanda: tela, bug, correção, melhoria e outras';
