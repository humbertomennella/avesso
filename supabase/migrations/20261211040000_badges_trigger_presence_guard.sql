-- AVESSO emblemas: guarda de presenca no trigger de perfis.
--
-- Problema (producao, 11/12/2026): o trigger avesso_badges_evaluate_profiles
-- avaliava os 100 emblemas em TODO update de profiles, e o heartbeat de
-- presenca atualiza last_seen / online_until / updated_at a cada 10s por
-- usuario online. Cada batimento disparava dezenas de consultas, estourou
-- statement timeout e o pool (Data API com ~33% de falhas, 504/500 em
-- feed, login, DMs, historias e emblemas).
--
-- Correcao: so avalia quando muda um campo que o avaliador realmente le de
-- profiles (created_at, bio, avatar_url, profile_wallpaper,
-- onboarding_completed_at). Updates so de presenca nao avaliam mais.
-- INSERT continua avaliando sempre (conta nova). Nenhuma regra de emblema
-- muda; a funcao avesso_evaluate_badges nao e tocada.
--
-- Idempotente: pode rodar de novo sem efeito. So recria a funcao do
-- trigger; o trigger em si nao muda.

create or replace function private.trg_avesso_badges_evaluate()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_other uuid;
begin
  if tg_table_name = 'posts' and tg_op = 'INSERT' then
    perform public.avesso_evaluate_badges(new.author_id);
  elsif tg_table_name = 'responses' and tg_op = 'INSERT' then
    perform public.avesso_evaluate_badges(new.author_id);
    select p.author_id into v_other from public.posts p where p.id = new.post_id;
    if v_other is not null and v_other <> new.author_id then
      perform public.avesso_evaluate_badges(v_other);
    end if;
  elsif tg_table_name = 'post_reactions' and tg_op = 'INSERT' then
    perform public.avesso_evaluate_badges(new.user_id);
    select p.author_id into v_other from public.posts p where p.id = new.post_id;
    if v_other is not null and v_other <> new.user_id then
      perform public.avesso_evaluate_badges(v_other);
    end if;
  elsif tg_table_name = 'plaza_messages' and tg_op = 'INSERT' then
    if new.user_id is not null then
      perform public.avesso_evaluate_badges(new.user_id);
      -- #47 assembleia_geral: pico de simultaneidade no momento da mensagem.
      if public.avesso_concurrent_users(new.created_at) > 100 then
        perform public.avesso_grant_badge(
          new.user_id, 'assembleia_geral', 'auto:plaza_peak_100',
          jsonb_build_object(
            'concurrent_users', public.avesso_concurrent_users(new.created_at),
            'at', new.created_at));
      end if;
    end if;
  elsif tg_table_name = 'direct_messages' and tg_op = 'INSERT' then
    perform public.avesso_evaluate_badges(new.sender_id);
    if new.recipient_id is not null and new.recipient_id <> new.sender_id then
      perform public.avesso_evaluate_badges(new.recipient_id);
    end if;
  elsif tg_table_name = 'friendships' and (tg_op = 'INSERT' or tg_op = 'UPDATE') then
    if new.status = 'accepted' then
      perform public.avesso_evaluate_badges(new.requester_id);
      perform public.avesso_evaluate_badges(new.addressee_id);
    end if;
  elsif tg_table_name = 'stories' and tg_op = 'INSERT' then
    perform public.avesso_evaluate_badges(new.author_id);
  elsif tg_table_name = 'story_reactions' and tg_op = 'INSERT' then
    perform public.avesso_evaluate_badges(new.user_id);
    select s.author_id into v_other from public.stories s where s.id = new.story_id;
    if v_other is not null and v_other <> new.user_id then
      perform public.avesso_evaluate_badges(v_other);
    end if;
  elsif tg_table_name = 'story_comments' and tg_op = 'INSERT' then
    perform public.avesso_evaluate_badges(new.user_id);
    select s.author_id into v_other from public.stories s where s.id = new.story_id;
    if v_other is not null and v_other <> new.user_id then
      perform public.avesso_evaluate_badges(v_other);
    end if;
  elsif tg_table_name = 'guestbook_entries' and tg_op = 'INSERT' then
    perform public.avesso_evaluate_badges(new.author_id);
    if new.profile_id is not null and new.profile_id <> new.author_id then
      perform public.avesso_evaluate_badges(new.profile_id);
    end if;
  elsif tg_table_name = 'profile_photos' and tg_op = 'INSERT' then
    perform public.avesso_evaluate_badges(new.user_id);
  elsif tg_table_name = 'profiles' and (tg_op = 'INSERT' or tg_op = 'UPDATE') then
    -- GUARDA DE PRESENCA (11/12/2026): o heartbeat atualiza last_seen /
    -- online_until / updated_at a cada 10s; sem guarda, cada batimento
    -- avaliava os 100 emblemas (dezenas de consultas) e estourava
    -- statement timeout e o pool (504/500 em producao). O avaliador so le
    -- de profiles: created_at, bio, avatar_url, profile_wallpaper e
    -- onboarding_completed_at -- so avalia quando um deles muda.
    if tg_op = 'INSERT'
       or old.bio is distinct from new.bio
       or old.avatar_url is distinct from new.avatar_url
       or old.profile_wallpaper is distinct from new.profile_wallpaper
       or old.onboarding_completed_at is distinct from new.onboarding_completed_at
       or old.created_at is distinct from new.created_at then
      perform public.avesso_evaluate_badges(new.id);
    end if;
  end if;
  return new;
exception when others then
  raise warning 'avesso badges: trigger % em % falhou: %', tg_op, tg_table_name, sqlerrm;
  return new;
end;
$$;
revoke all on function private.trg_avesso_badges_evaluate() from public, anon, authenticated;
