-- Alternativa manual para bases sem histórico Alembic. NÃO executar após alembic upgrade head.
BEGIN;
ALTER TABLE public.projetos ADD COLUMN IF NOT EXISTS favorito BOOLEAN NOT NULL DEFAULT FALSE;
CREATE TABLE IF NOT EXISTS public.itens_checklist_versao (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  versao_id UUID NOT NULL REFERENCES public.versoes(id) ON DELETE CASCADE,
  texto VARCHAR(180) NOT NULL,
  concluido BOOLEAN NOT NULL DEFAULT FALSE,
  ordem INTEGER NOT NULL DEFAULT 0,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS ix_itens_checklist_versao_versao_ordem
  ON public.itens_checklist_versao(versao_id, ordem);
COMMENT ON COLUMN public.projetos.favorito IS 'Projeto destacado pelo proprietário no workspace';
COMMENT ON TABLE public.itens_checklist_versao IS 'Verificações de lançamento por versão do projeto';
COMMENT ON COLUMN public.itens_checklist_versao.texto IS 'Descrição da verificação a ser realizada';
COMMIT;
