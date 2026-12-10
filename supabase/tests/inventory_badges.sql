-- AVESSO // verificações de Inventário + Badges
-- Seguro para execução em staging/produção: somente leitura e exceções de validação.

DO $$
DECLARE
  v_mode text;
  v_seeded bigint;
  v_missing_inventory bigint;
  v_invalid_equipment bigint;
  v_rls_missing bigint;
  v_trigger_count bigint;
BEGIN
  SELECT mode INTO v_mode
  FROM public.avesso_economy_settings
  WHERE id='global';
  IF v_mode <> 'shadow' THEN
    RAISE EXCEPTION 'economia deveria continuar em shadow, está %',v_mode;
  END IF;

  SELECT count(*) INTO v_seeded
  FROM public.badges
  WHERE slug IN ('primeira_dobra','presenca_real','voz_da_praca','cumplice_de_verdade')
    AND active=true;
  IF v_seeded <> 4 THEN
    RAISE EXCEPTION 'catálogo inicial de badges incompleto: %/4',v_seeded;
  END IF;

  SELECT count(*) INTO v_missing_inventory
  FROM public.user_badges ub
  JOIN public.avesso_item_catalog c ON c.badge_id=ub.badge_id
  LEFT JOIN public.avesso_user_inventory i
    ON i.user_id=ub.user_id AND i.item_id=c.id
  WHERE i.user_id IS NULL;
  IF v_missing_inventory <> 0 THEN
    RAISE EXCEPTION 'badges sem item sincronizado no inventário: %',v_missing_inventory;
  END IF;

  SELECT count(*) INTO v_invalid_equipment
  FROM public.avesso_user_equipment e
  LEFT JOIN public.user_badges ub
    ON ub.user_id=e.user_id AND ub.badge_id=e.primary_badge_id
  WHERE e.primary_badge_id IS NOT NULL AND ub.user_id IS NULL;
  IF v_invalid_equipment <> 0 THEN
    RAISE EXCEPTION 'equipamentos apontando para badge não possuído: %',v_invalid_equipment;
  END IF;

  SELECT count(*) INTO v_rls_missing
  FROM pg_class c
  JOIN pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname='public'
    AND c.relname IN ('avesso_item_catalog','avesso_user_inventory','avesso_user_equipment')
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
  IF NOT has_table_privilege('authenticated','public.avesso_user_equipment','UPDATE') THEN
    RAISE EXCEPTION 'usuário autenticado precisa poder atualizar o próprio equipamento via RLS';
  END IF;

  SELECT count(*) INTO v_trigger_count
  FROM pg_trigger
  WHERE tgrelid='public.user_badges'::regclass
    AND tgname='avesso_user_badges_inventory_sync'
    AND NOT tgisinternal;
  IF v_trigger_count <> 1 THEN
    RAISE EXCEPTION 'trigger de sincronização de badge ausente ou duplicado: %',v_trigger_count;
  END IF;
END $$;

-- [emblemas-100] verificação do catálogo de 100 (migration 20261210180000)
-- Catálogo de 100 emblemas (adotado 10 Dez 2026): todos os slugs presentes
-- e ativos; raridades common 17 / uncommon 32 / rare 30 / epic 16 / event 5;
-- 76 artes PNG + 24 placeholders; settings com beta_cutoff NULL (desabilitado);
-- log de modos + funções de concessão/avaliação presentes.
DO $$
DECLARE
  v_adopted text[] := array[
    'primeira_dobra',
    'boas_vindas_do_sistema',
    'presenca_real',
    'voz_da_praca',
    'cumplice_de_verdade',
    'primeira_publicacao',
    'mes_inteiro',
    'meio_ano_aqui',
    'cem_horas',
    'mil_publicacoes',
    'primeira_resposta',
    'conversa_fiada',
    'eco_da_praca',
    'recado_deixado',
    'detector_de_humanos',
    'pane_apreciada',
    'primeiro_relato',
    'canto_arrumado',
    'filho_da_noite',
    'escriba_da_madrugada',
    'cacador_de_panes',
    'ano_zero',
    'conselho_do_velho_chico',
    'audiencia_com_a_maquina',
    'bateu_o_ponto',
    'fregues_do_fluxo',
    'inquilino_do_avesso',
    'mobiliario_fixo',
    'maratona_silenciosa',
    'retorno_nao_solicitado',
    'insistencia_cronica',
    'monologo_inicial',
    'discurso_do_palanque',
    'cronista_do_cotidiano',
    'arquivista_do_caos',
    'rascunho_infinito',
    'minimalista_compulsivo',
    'cabo_de_guerra',
    'arquivo_morto',
    'passageiro_da_praca',
    'falador_de_esquina',
    'habitante_do_coreto',
    'voz_da_razao',
    'puxador_de_conversa',
    'agente_do_debate',
    'interferencia_na_linha',
    'assembleia_geral',
    'aperto_de_mao_criptografado',
    'dupla_dinamica',
    'rede_de_cobertura',
    'sindicato_dos_cumplices',
    'sussurro_no_escuro',
    'conversa_de_canto',
    'correspondente_oculto',
    'confidente_maximo',
    'amargura_sincera',
    'selo_de_utilidade',
    'preservador_analogico',
    'velocidade_de_conexao',
    'capturador_de_carbono',
    'remorso_literario',
    'concordancia_dolorosa',
    'simpatia_pelo_erro',
    'gosto_amargo_alheio',
    'utilidade_publica',
    'patrimonio_magnetico',
    'homologado_pelo_barulho',
    'evidencia_biologica',
    'tortura_textual',
    'cumplice_de_consenso',
    'efeito_pane',
    'flash_efemero',
    'cineasta_do_absurdo',
    'cronica_do_dia',
    'espectador_assiduo',
    'album_de_familia_estranha',
    'galeria_de_evidencias',
    'curador_de_recados',
    'visitante_de_canto',
    'testemunha_ocular',
    'agente_do_cotidiano',
    'entusiasta_da_desordem',
    'turista_de_realidades',
    'espectador_profissional',
    'nativo_do_mundo',
    'general_do_caos',
    'trimestre_de_sobrevivencia',
    'veterano_de_meia_tigela',
    'primeiro_ciclo',
    'duas_voltas',
    'aniversariante_do_fluxo',
    'vigilante_do_fim_do_ano',
    'madrugador_de_domingo',
    'detector_de_feriado',
    'abalo_sismico',
    'mare_de_reacoes',
    'voz_ecoante',
    'equilibrio_instavel',
    'madrugada_em_claro',
    'cidadao_do_avesso'];
  v_present bigint;
  v_rarity record;
  v_bad_slug text;
  v_bad_name text;
  v_png bigint;
  v_placeholder bigint;
  v_dup bigint;
  v_no_criteria bigint;
  v_no_badge_id bigint;
  v_settings bigint;
  v_mode_history bigint;
  v_trigger bigint;
  v_fn bigint;
  v_orig_png bigint;
BEGIN
  SELECT count(*) INTO v_present
  FROM public.badges b
  WHERE b.slug = ANY(v_adopted) AND b.active = true;
  IF v_present <> 100 THEN
    RAISE EXCEPTION 'catálogo de 100 incompleto: %/100 emblemas adotados ativos', v_present;
  END IF;

  FOR v_rarity IN
    SELECT c.rarity, count(*) AS n
    FROM public.avesso_item_catalog c
    WHERE c.item_type = 'badge' AND c.slug = ANY(v_adopted)
    GROUP BY c.rarity
  LOOP
    IF (v_rarity.rarity = 'common' AND v_rarity.n <> 17)
      OR (v_rarity.rarity = 'uncommon' AND v_rarity.n <> 32)
      OR (v_rarity.rarity = 'rare' AND v_rarity.n <> 30)
      OR (v_rarity.rarity = 'epic' AND v_rarity.n <> 16)
      OR (v_rarity.rarity = 'event' AND v_rarity.n <> 5) THEN
      RAISE EXCEPTION 'raridade % com % (esperado 17/32/30/16/5)', v_rarity.rarity, v_rarity.n;
    END IF;
  END LOOP;

  SELECT slug INTO v_bad_slug FROM public.badges
  WHERE slug = ANY(v_adopted) AND slug !~ '^[a-z0-9_-]{2,50}$' LIMIT 1;
  IF v_bad_slug IS NOT NULL THEN
    RAISE EXCEPTION 'slug fora do padrão: %', v_bad_slug;
  END IF;
  SELECT name INTO v_bad_name FROM public.badges
  WHERE slug = ANY(v_adopted) AND (char_length(name) < 2 OR char_length(name) > 60) LIMIT 1;
  IF v_bad_name IS NOT NULL THEN
    RAISE EXCEPTION 'nome fora de 2-60 caracteres: %', v_bad_name;
  END IF;

  SELECT count(*) INTO v_png FROM public.badges
  WHERE slug = ANY(v_adopted) AND image_path LIKE 'assets/badges/%.png';
  IF v_png <> 76 THEN
    RAISE EXCEPTION 'artes PNG: % (esperado 76)', v_png;
  END IF;
  SELECT count(*) INTO v_placeholder FROM public.badges
  WHERE slug = ANY(v_adopted) AND image_path = 'assets/avesso-app-icon.svg';
  IF v_placeholder <> 24 THEN
    RAISE EXCEPTION 'placeholders: % (esperado 24, #25-#48)', v_placeholder;
  END IF;
  SELECT count(*) INTO v_orig_png FROM public.badges
  WHERE slug IN ('primeira_dobra','presenca_real','voz_da_praca','cumplice_de_verdade')
    AND image_path LIKE 'assets/badges/%.png';
  IF v_orig_png <> 4 THEN
    RAISE EXCEPTION 'os 4 emblemas originais deveriam ter arte PNG nova: %/4', v_orig_png;
  END IF;

  SELECT count(*) INTO v_dup FROM (
    SELECT slug FROM public.badges WHERE slug = ANY(v_adopted) GROUP BY slug HAVING count(*) > 1
  ) d;
  IF v_dup <> 0 THEN
    RAISE EXCEPTION 'slugs duplicados em badges: %', v_dup;
  END IF;
  SELECT count(*) INTO v_dup FROM (
    SELECT slug FROM public.avesso_item_catalog WHERE item_type = 'badge' AND slug = ANY(v_adopted)
    GROUP BY slug HAVING count(*) > 1
  ) d;
  IF v_dup <> 0 THEN
    RAISE EXCEPTION 'slugs duplicados no catálogo: %', v_dup;
  END IF;

  SELECT count(*) INTO v_no_criteria FROM public.avesso_item_catalog c
  WHERE c.item_type = 'badge' AND c.slug = ANY(v_adopted)
    AND (c.metadata ->> 'criteria') IS NULL;
  IF v_no_criteria <> 0 THEN
    RAISE EXCEPTION 'itens do catálogo sem metadata.criteria: %', v_no_criteria;
  END IF;
  SELECT count(*) INTO v_no_badge_id FROM public.avesso_item_catalog c
  WHERE c.item_type = 'badge' AND c.slug = ANY(v_adopted) AND c.badge_id IS NULL;
  IF v_no_badge_id <> 0 THEN
    RAISE EXCEPTION 'itens do catálogo sem badge_id: %', v_no_badge_id;
  END IF;

  SELECT count(*) INTO v_settings FROM public.avesso_badge_settings WHERE id = 'global';
  IF v_settings <> 1 THEN
    RAISE EXCEPTION 'avesso_badge_settings sem linha global';
  END IF;
  IF EXISTS (SELECT 1 FROM public.avesso_badge_settings WHERE id = 'global' AND beta_cutoff IS NOT NULL) THEN
    RAISE EXCEPTION 'beta_cutoff deveria ser NULL por padrão (desabilitado)';
  END IF;

  SELECT count(*) INTO v_mode_history FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relname = 'avesso_mode_history' AND c.relrowsecurity = true;
  IF v_mode_history <> 1 THEN
    RAISE EXCEPTION 'avesso_mode_history ausente ou sem RLS';
  END IF;
  SELECT count(*) INTO v_trigger FROM pg_trigger
  WHERE tgrelid = 'public.user_world_preferences'::regclass
    AND tgname = 'avesso_badges_on_mode_change' AND NOT tgisinternal;
  IF v_trigger <> 1 THEN
    RAISE EXCEPTION 'trigger de histórico de modos ausente: %', v_trigger;
  END IF;

  SELECT count(*) INTO v_fn FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.proname IN ('avesso_grant_badge', 'avesso_evaluate_badges')
    AND p.prosecdef = true;
  IF v_fn <> 2 THEN
    RAISE EXCEPTION 'funções de emblemas ausentes ou sem security definer: %/2', v_fn;
  END IF;
END $$;
