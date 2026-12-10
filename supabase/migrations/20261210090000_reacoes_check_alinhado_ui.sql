-- AVESSO: alinhar o CHECK de post_reactions com as 8 reações da UI.
--
-- Causa raiz (tour de interação, 10 Dec 2026, como @avesso): a migration
-- 20261001014500_stories_avesso_retro.sql trocou o CHECK para 7 valores
-- ('li_me_arrependi','infelizmente_concordo','modem_julgou','melhor_offline',
-- 'fingir_nao_vi','argumento_carregando','virou_reuniao') que a UI nunca
-- usou. A UI envia os 8 ids de ACID_REACTIONS (app.js); só 2 passam no
-- CHECK. Os outros 6 morrem com check_violation (23514) no upsert de
-- toggleReaction e o app mostra "A reação teve uma reação adversa.", sem
-- somar contador e sem persistir após reload. As 2 reações testadas no
-- tour ('infelizmente gostei' e 'isso prestou') estão entre as 6 rejeitadas.
--
-- O conjunto da UI é a fonte canônica: é o que o usuário vê (8 reações no
-- feed) e o conjunto do banco não tem nenhuma representação na UI, no app
-- ou nas Edge Functions. Linhas antigas com valores fora do novo conjunto
-- não são renderizáveis (renderFeed só mapeia ACID_REACTIONS) e são
-- removidas antes de trocar o CHECK — mesmo precedente da 20261001014500,
-- que apagou tudo exceto 'li_me_arrependi'.
--
-- Aplicar manualmente no Supabase de produção (como as demais migrations).

delete from public.post_reactions
where reaction not in (
  'infelizmente_gostei',
  'isso_prestou',
  'salvaria_disquete',
  'modem_aprovou',
  'humano_detectado',
  'li_me_arrependi',
  'infelizmente_concordo',
  'pane_mas_gostei'
);

alter table public.post_reactions
  drop constraint if exists post_reactions_reaction_check;

alter table public.post_reactions
  add constraint post_reactions_reaction_check
  check (reaction in (
    'infelizmente_gostei',
    'isso_prestou',
    'salvaria_disquete',
    'modem_aprovou',
    'humano_detectado',
    'li_me_arrependi',
    'infelizmente_concordo',
    'pane_mas_gostei'
  ));
