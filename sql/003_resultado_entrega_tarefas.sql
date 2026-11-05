-- Executar no SQL Editor do Supabase correto, somente se o banco não for
-- gerenciado por Alembic. Não remove ou modifica tarefas existentes.
-- Seguro para reexecução em banco onde a coluna já existe.

ALTER TABLE public.tarefas
    ADD COLUMN IF NOT EXISTS resultado_entrega TEXT;

COMMENT ON COLUMN public.tarefas.resultado_entrega
    IS 'Resumo opcional do que foi realizado na conclusão da tarefa';
