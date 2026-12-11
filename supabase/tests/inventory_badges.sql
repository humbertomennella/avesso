-- AVESSO // verificação pós-remoção dos emblemas (11/12/2026)
-- Seguro para execução em staging/produção: somente leitura e exceções
-- de validação. Confere que o sistema de emblemas não existe mais e que
-- o inventário/catálogo (mercado) continua íntegro.
--
-- Remoção: migration 20261211050000_remover_emblemas.sql (PR fix/remover-emblemas).
-- O sistema de emblemas será reimplementado mais tarde com outro desenho.

DO $$
DECLARE
  v_mode text;
  v_rls_missing bigint;
  v_badge_rows bigint;
BEGIN
  -- A economia continua em shadow mode.
  SELECT mode INTO v_mode
  FROM public.avesso_economy_settings
  WHERE id='global';
  IF v_mode <> 'shadow' THEN
    RAISE EXCEPTION 'economia deveria continuar em shadow, está %',v_mode;
  END IF;

  -- RLS continua ativa no catálogo e no inventário (mercado).
  SELECT count(*) INTO v_rls_missing
  FROM pg_class c
  JOIN pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname='public'
    AND c.relname IN ('avesso_item_catalog','avesso_user_inventory')
    AND c.relrowsecurity=false;
  IF v_rls_missing <> 0 THEN
    RAISE EXCEPTION 'tabelas do inventário sem RLS: %',v_rls_missing;
  END IF;

  IF has_table_privilege('anon','public.avesso_item_catalog','SELECT') THEN
    RAISE EXCEPTION 'anon não deve ler catálogo econômico';
  END IF;
  IF has_table_privilege('anon','public.avesso_user_inventory','SELECT') THEN
    RAISE EXCEPTION 'anon não deve ler inventário';
  END IF;
  IF has_table_privilege('authenticated','public.avesso_user_inventory','INSERT') THEN
    RAISE EXCEPTION 'cliente autenticado não pode inserir inventário';
  END IF;
  IF has_table_privilege('authenticated','public.avesso_item_catalog','INSERT') THEN
    RAISE EXCEPTION 'cliente autenticado não pode inserir catálogo';
  END IF;

  -- Nenhuma linha de emblema pode restar no catálogo.
  SELECT count(*) INTO v_badge_rows
  FROM public.avesso_item_catalog
  WHERE item_type='badge';
  IF v_badge_rows <> 0 THEN
    RAISE EXCEPTION 'linhas de emblema restantes no catálogo: %',v_badge_rows;
  END IF;
END $$;

-- Verificação da remoção: tabelas, funções, triggers e coluna de emblemas
-- não existem mais; o snapshot da dashboard não referencia emblemas.
DO $$
DECLARE
  v_left bigint;
BEGIN
  SELECT count(*) INTO v_left
  FROM pg_class c
  JOIN pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname='public'
    AND c.relname IN ('badges','user_badges','avesso_mode_history','avesso_badge_settings','avesso_user_equipment');
  IF v_left <> 0 THEN
    RAISE EXCEPTION 'tabelas de emblemas ainda existem: %',v_left;
  END IF;

  SELECT count(*) INTO v_left
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE (n.nspname='public' AND p.proname IN (
      'avesso_grant_badge','avesso_mode_at','avesso_concurrent_users','avesso_evaluate_badges',
      'avesso_sync_badge_inventory','avesso_sync_badge_catalog',
      'owner_upsert_badge','owner_grant_badge','owner_create_badge','owner_assign_badge','owner_remove_badge'))
     OR (n.nspname='private' AND p.proname IN (
      'trg_avesso_badges_evaluate','trg_avesso_badges_on_mode_change','trg_avesso_badges_on_session'));
  IF v_left <> 0 THEN
    RAISE EXCEPTION 'funções de emblemas ainda existem: %',v_left;
  END IF;

  SELECT count(*) INTO v_left
  FROM pg_trigger
  WHERE tgname LIKE 'avesso_badges%'
     OR tgname IN ('avesso_user_badges_inventory_sync','avesso_badges_catalog_sync');
  IF v_left <> 0 THEN
    RAISE EXCEPTION 'triggers de emblemas ainda existem: %',v_left;
  END IF;

  SELECT count(*) INTO v_left
  FROM information_schema.columns
  WHERE table_schema='public'
    AND table_name='avesso_item_catalog'
    AND column_name='badge_id';
  IF v_left <> 0 THEN
    RAISE EXCEPTION 'coluna badge_id ainda existe em avesso_item_catalog';
  END IF;

  IF pg_get_functiondef('public.staff_dashboard_snapshot()'::regprocedure) LIKE '%badges%' THEN
    RAISE EXCEPTION 'staff_dashboard_snapshot ainda referencia emblemas';
  END IF;

  RAISE NOTICE 'REMOÇÃO OK: nenhum objeto de emblemas; inventário/catálogo íntegros';
END $$;
