-- AVESSO // Remoção completa do sistema de emblemas (11/12/2026).
--
-- Decisão do usuário: os emblemas serão reimplementados mais tarde com um
-- sistema diferente. Por enquanto, tudo do sistema antigo sai: avaliação
-- automática, catálogo, galeria, equipamento e tabelas.
--
-- ATENÇÃO — EFEITO PERMANENTE EM PRODUÇÃO: derrubar as tabelas apaga os
-- emblemas concedidos (user_badges) e o histórico de modos
-- (avesso_mode_history). O catálogo pode ser recriado re-rodando a
-- migration antiga 20261210180000_emblemas_catalogo_100_auto.sql, mas as
-- concessões e o histórico NÃO voltam. Os 76 PNGs em assets/badges/ ficam
-- no repositório sem uso (remoção em massa só via github.com).
--
-- O QUE FICA: tabelas avesso_item_catalog e avesso_user_inventory (sistema
-- de mercado/inventário), funções/triggers do mercado, RLS do mercado,
-- colunas onboarding_completed_at/onboarding_version de profiles, e a
-- migration original 20261210180000 (histórico).
--
-- Idempotente: tudo com IF EXISTS; pode rodar de novo sem efeito.
-- Ordem: triggers -> snapshot da dashboard -> linhas do catálogo/inventário
-- -> coluna badge_id -> funções -> tabelas.

-- ---------------------------------------------------------------------------
-- 1. Triggers de avaliação automática de emblemas (14) + sincronização (2).
--    Sem eles, nada mais avalia nem sincroniza emblemas.
-- ---------------------------------------------------------------------------
drop trigger if exists avesso_badges_evaluate_posts on public.posts;
drop trigger if exists avesso_badges_evaluate_responses on public.responses;
drop trigger if exists avesso_badges_evaluate_post_reactions on public.post_reactions;
drop trigger if exists avesso_badges_evaluate_plaza on public.plaza_messages;
drop trigger if exists avesso_badges_evaluate_dms on public.direct_messages;
drop trigger if exists avesso_badges_evaluate_friendships on public.friendships;
drop trigger if exists avesso_badges_evaluate_stories on public.stories;
drop trigger if exists avesso_badges_evaluate_story_reactions on public.story_reactions;
drop trigger if exists avesso_badges_evaluate_story_comments on public.story_comments;
drop trigger if exists avesso_badges_evaluate_guestbook on public.guestbook_entries;
drop trigger if exists avesso_badges_evaluate_photos on public.profile_photos;
drop trigger if exists avesso_badges_evaluate_profiles on public.profiles;
drop trigger if exists avesso_badges_on_mode_change on public.user_world_preferences;
drop trigger if exists avesso_badges_on_session on public.avesso_activity_sessions;
drop trigger if exists avesso_user_badges_inventory_sync on public.user_badges;
drop trigger if exists avesso_badges_catalog_sync on public.badges;

-- ---------------------------------------------------------------------------
-- 2. staff_dashboard_snapshot() sem as chaves badges/user_badges.
--    A versão anterior selecionava de public.badges e public.user_badges;
--    sem esta redefinição, a dashboard do administrador quebraria ao
--    derrubar as tabelas. Corpo idêntico ao da migration
--    20261001074500 (definição final), menos as duas chaves.
-- ---------------------------------------------------------------------------
create or replace function public.staff_dashboard_snapshot()
returns jsonb
language plpgsql
stable
security definer
set search_path=public
as $$
declare r text:=public.current_staff_role(); result jsonb;
begin
  if r is null then raise exception 'forbidden' using errcode='42501'; end if;

  select jsonb_build_object(
    'role',r,
    'counts',jsonb_build_object(
      'users',(select count(*) from public.profiles),
      'online_now',(select count(*) from public.profiles where presence_mode<>'invisible' and online_until>now()),
      'reports_open',(select count(*) from public.reports where status in ('aberto','em_analise','encaminhado')),
      'alerts_open',(select count(*) from public.moderation_alerts where status in ('novo','em_analise','encaminhado')),
      'suspended_users',(select count(*) from public.user_moderation where suspended and (suspended_until is null or suspended_until>now())),
      'staff',(select count(*) from public.admin_users)
    ),
    'users',coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',p.id,'display_name',p.display_name,'handle',p.handle,'avatar_url',p.avatar_url,'status_message',p.status_message,
        'created_at',p.created_at,'presence_mode',p.presence_mode,'last_seen',p.last_seen,'online_until',p.online_until,
        'staff_role',a.role,
        'suspended',coalesce(m.suspended,false) and (m.suspended_until is null or m.suspended_until>now()),
        'suspension_reason',coalesce(m.reason,''),'suspended_until',m.suspended_until
      ) order by p.created_at desc)
      from (select * from public.profiles order by created_at desc limit 150) p
      left join public.admin_users a on a.user_id=p.id
      left join public.user_moderation m on m.user_id=p.id
    ),'[]'::jsonb),
    'staff',coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',p.id,'display_name',p.display_name,'handle',p.handle,'avatar_url',p.avatar_url,'role',a.role,'created_at',a.created_at,
        'warnings',(select count(*) from public.staff_warnings w where w.staff_user_id=p.id and w.active)
      ) order by public.staff_role_rank(a.role) desc,p.display_name)
      from public.admin_users a join public.profiles p on p.id=a.user_id
    ),'[]'::jsonb),
    'reports',coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',x.id,'reason',x.reason,'details',x.details,'status',x.status,'priority',x.priority,'created_at',x.created_at,
        'post_id',x.post_id,'reported_profile_id',x.reported_profile_id,'assigned_to',x.assigned_to,'staff_notes',x.staff_notes,'resolution',x.resolution,
        'reporter',jsonb_build_object('id',x.reporter_id,'display_name',x.reporter_name,'handle',x.reporter_handle),
        'reported_profile',case when x.reported_profile_id is null then null else jsonb_build_object('id',x.reported_profile_id,'display_name',x.reported_name,'handle',x.reported_handle) end
      ) order by x.created_at desc)
      from (
        select rr.*,rp.display_name reporter_name,rp.handle reporter_handle,tp.display_name reported_name,tp.handle reported_handle
        from public.reports rr
        left join public.profiles rp on rp.id=rr.reporter_id
        left join public.profiles tp on tp.id=rr.reported_profile_id
        order by rr.created_at desc limit 120
      ) x
    ),'[]'::jsonb),
    'alerts',coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',m.id,'source_type',m.source_type,'source_id',m.source_id,'user_id',m.user_id,'matched_term',m.matched_term,
        'excerpt',m.excerpt,'severity',m.severity,'status',m.status,'assigned_to',m.assigned_to,'resolution',m.resolution,'created_at',m.created_at,
        'user_handle',p.handle,'user_name',p.display_name
      ) order by m.created_at desc)
      from (select * from public.moderation_alerts order by created_at desc limit 120) m
      left join public.profiles p on p.id=m.user_id
    ),'[]'::jsonb),
    'terms',coalesce((select jsonb_agg(to_jsonb(t) order by t.category,t.term) from public.moderation_terms t),'[]'::jsonb),
    'warnings',case when public.staff_role_rank(r)>=20 then coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',w.id,'staff_user_id',w.staff_user_id,'issued_by',w.issued_by,'reason',w.reason,'severity',w.severity,
        'active',w.active,'created_at',w.created_at,'staff_handle',p.handle,'staff_name',p.display_name,'issuer_handle',i.handle
      ) order by w.created_at desc)
      from public.staff_warnings w
      join public.profiles p on p.id=w.staff_user_id
      join public.profiles i on i.id=w.issued_by
    ),'[]'::jsonb) else '[]'::jsonb end,
    'site',case when r='owner' then coalesce((select to_jsonb(s) from public.site_settings s where id='global'),'{}'::jsonb) else '{}'::jsonb end,
    'content_blocks',case when r='owner' then coalesce((select jsonb_agg(to_jsonb(b) order by b.page_slug,b.sort_order,b.updated_at desc) from public.site_content_blocks b),'[]'::jsonb) else '[]'::jsonb end,
    'site_overrides',case when r='owner' then coalesce((select jsonb_agg(to_jsonb(o) order by o.sort_order,o.updated_at desc) from public.site_overrides o),'[]'::jsonb) else '[]'::jsonb end,
    'assets',case when r='owner' then coalesce((select jsonb_agg(to_jsonb(a) order by a.created_at desc) from public.admin_assets a),'[]'::jsonb) else '[]'::jsonb end,
    'characters',case when r='owner' then coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',c.id,'slug',c.slug,'name',c.name,'role',c.role,'bio',c.bio,'accent_color',c.accent_color,
        'avatar_url',c.avatar_url,'image_path',c.image_path,'personality',c.personality,'home_location',c.home_location,
        'presence_state',c.presence_state,'rarity',c.rarity,'ai_enabled',c.ai_enabled,'is_active',c.is_active,
        'ai_profile',case when ai.character_id is null then null else to_jsonb(ai) end
      ) order by c.slug)
      from public.characters c left join public.character_ai_profiles ai on ai.character_id=c.id
    ),'[]'::jsonb) else '[]'::jsonb end,
    'dialogues',case when r='owner' then coalesce((select jsonb_agg(to_jsonb(d) order by d.created_at desc) from public.character_dialogues d),'[]'::jsonb) else '[]'::jsonb end,
    'audit',case when r='owner' then coalesce((select jsonb_agg(to_jsonb(a) order by a.created_at desc) from (select * from public.admin_audit_log order by created_at desc limit 120) a),'[]'::jsonb) else '[]'::jsonb end
  ) into result;
  return result;
end;
$$;
revoke all on function public.staff_dashboard_snapshot() from public;
grant execute on function public.staff_dashboard_snapshot() to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Linhas de emblemas do inventário e do catálogo (só emblemas).
--    O inventário referencia o catálogo (ON DELETE CASCADE), mas a exclusão
--    é explícita nas duas tabelas para não depender da cascata.
-- ---------------------------------------------------------------------------
delete from public.avesso_user_inventory
where item_id in (select id from public.avesso_item_catalog where item_type = 'badge');

delete from public.avesso_item_catalog
where item_type = 'badge';

-- ---------------------------------------------------------------------------
-- 4. Coluna badge_id do catálogo (+ CHECK que a acompanhava).
--    Sem ela, a FK para public.badges some e a tabela badges pode cair.
--    O catálogo segue funcionando para os demais tipos de item
--    (avatar, theme, emoticon_pack, music, profile_frame, title).
-- ---------------------------------------------------------------------------
alter table public.avesso_item_catalog
  drop constraint if exists avesso_item_catalog_badge_check;
alter table public.avesso_item_catalog
  drop column if exists badge_id;

-- ---------------------------------------------------------------------------
-- 5. Funções de emblemas.
-- ---------------------------------------------------------------------------
drop function if exists public.avesso_grant_badge(uuid, text, text, jsonb);
drop function if exists public.avesso_mode_at(uuid, timestamptz);
drop function if exists public.avesso_concurrent_users(timestamptz);
drop function if exists public.avesso_evaluate_badges(uuid);
drop function if exists private.trg_avesso_badges_evaluate();
drop function if exists private.trg_avesso_badges_on_mode_change();
drop function if exists private.trg_avesso_badges_on_session();
drop function if exists public.avesso_sync_badge_inventory();
drop function if exists public.avesso_sync_badge_catalog();
drop function if exists public.owner_upsert_badge(uuid, text, text, text, text, boolean);
drop function if exists public.owner_grant_badge(uuid, uuid, boolean);
drop function if exists public.owner_create_badge(uuid, text, text, text);
drop function if exists public.owner_assign_badge(uuid, uuid);
drop function if exists public.owner_remove_badge(uuid, uuid);

-- ---------------------------------------------------------------------------
-- 6. Tabelas de emblemas.
--    avesso_user_equipment só existia para guardar o emblema equipado
--    (primary_badge_id); suas policies RLS referenciavam badges/user_badges.
-- ---------------------------------------------------------------------------
drop table if exists public.avesso_user_equipment;
drop table if exists public.user_badges;
drop table if exists public.badges;
drop table if exists public.avesso_mode_history;
drop table if exists public.avesso_badge_settings;
