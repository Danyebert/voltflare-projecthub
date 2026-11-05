-- Execute apenas no Supabase correspondente (teste OU produção) caso
-- opte pelo SQL Editor em vez de usar a migração Alembic 0002.
-- Não remove nem altera as tarefas existentes.

ALTER TABLE public.tarefas
    ADD COLUMN IF NOT EXISTS observacao TEXT;

COMMENT ON COLUMN public.tarefas.observacao
    IS 'Anotações adicionais opcionais da tarefa';
