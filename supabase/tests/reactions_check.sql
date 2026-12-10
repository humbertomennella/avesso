-- AVESSO // invariante: CHECK de post_reactions == ACID_REACTIONS (app.js)
-- Regressao do tour de 10 Dec 2026: o CHECK aceitava 7 valores que a UI
-- nunca enviou e rejeitava 6 dos 8 que a UI envia. O upsert de
-- toggleReaction morria com check_violation (23514) e o app mostrava
-- "A reação teve uma reação adversa.", sem contador e sem persistir.
-- Requer a migration 20261210090000_reacoes_check_alinhado_ui.sql aplicada.
-- Somente leitura e excecoes de validacao.

DO $$
DECLARE
  v_def text;
  v_allowed text[] := array['infelizmente_gostei','isso_prestou','salvaria_disquete','modem_aprovou','humano_detectado','li_me_arrependi','infelizmente_concordo','pane_mas_gostei'];
  v_stale text[] := array['modem_julgou','melhor_offline','fingir_nao_vi','argumento_carregando','virou_reuniao','suspeito','merece_cafe','caos_aprovado','isso_escalou'];
  v text;
BEGIN
  SELECT pg_get_constraintdef(oid) INTO v_def
  FROM pg_constraint
  WHERE conname = 'post_reactions_reaction_check'
    AND conrelid = 'public.post_reactions'::regclass;
  IF v_def IS NULL THEN
    RAISE EXCEPTION 'post_reactions_reaction_check ausente';
  END IF;
  FOREACH v IN ARRAY v_allowed LOOP
    IF v_def NOT LIKE '%''' || v || '''%' THEN
      RAISE EXCEPTION 'CHECK de post_reactions nao aceita % (valor da UI): %', v, v_def;
    END IF;
  END LOOP;
  FOREACH v IN ARRAY v_stale LOOP
    IF v_def LIKE '%''' || v || '''%' THEN
      RAISE EXCEPTION 'CHECK de post_reactions ainda aceita valor obsoleto %: %', v, v_def;
    END IF;
  END LOOP;
END $$;
