-- AVESSO emblemas: verificação da guarda de presença no trigger de perfis.
--
-- Rodar no SQL Editor do Supabase APÓS aplicar a migration
-- 20261211040000_badges_trigger_presence_guard.sql. Não escreve nada:
-- só confere se a guarda está na função e se o trigger continua existindo.
-- A prova de comportamento é observar a taxa de erros da Data API e o
-- site depois da aplicação (feed/login sem 504/500).
--
-- Verificação comportamental opcional (manual, sem efeito persistente):
--   BEGIN;
--   SELECT calls FROM pg_stat_user_functions
--     WHERE funcid = 'public.avesso_evaluate_badges(uuid)'::regprocedure;
--   UPDATE public.profiles
--     SET last_seen = now(), online_until = now() + interval '30 seconds',
--         updated_at = now()
--     WHERE id = (SELECT id FROM public.profiles ORDER BY created_at LIMIT 1);
--   SELECT calls FROM pg_stat_user_functions
--     WHERE funcid = 'public.avesso_evaluate_badges(uuid)'::regprocedure;
--   ROLLBACK;
-- Com a guarda, o contador NÃO aumenta no update só de presença.

-- 1. A guarda está na função do trigger.
DO $$
BEGIN
  IF pg_get_functiondef('private.trg_avesso_badges_evaluate()'::regprocedure)
     NOT LIKE '%is distinct from new.bio%' THEN
    RAISE EXCEPTION 'GUARDA AUSENTE: trg_avesso_badges_evaluate sem a guarda de presenca';
  END IF;
  RAISE NOTICE 'GUARDA OK: trg_avesso_badges_evaluate avalia perfis so quando bio/avatar/wallpaper/onboarding/created_at muda';
END $$;

-- 2. O trigger continua existindo em profiles.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgname = 'avesso_badges_evaluate_profiles'
      AND tgrelid = 'public.profiles'::regclass
  ) THEN
    RAISE EXCEPTION 'TRIGGER AUSENTE: avesso_badges_evaluate_profiles nao existe em public.profiles';
  END IF;
  RAISE NOTICE 'TRIGGER OK: avesso_badges_evaluate_profiles existe em public.profiles';
END $$;
