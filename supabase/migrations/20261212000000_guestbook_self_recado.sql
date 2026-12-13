-- AVESSO: recado na própria parede (B16)
-- PREPARADA LOCALMENTE — NÃO APLICADA. Aplicar junto do deploy da UI.
--
-- A policy atual (20261001062000) exige profile_id <> author_id e
-- amizade aceita, então deixar recado no próprio Canto é barrado
-- pela RLS mesmo com o formulário na tela. Esta versão mantém
-- autor = auth.uid(), bloqueio de suspenso e a exigência de amizade
-- para parede alheia, e libera apenas profile_id = author_id.
--
-- ATENÇÃO (economia shadow): o trigger avesso_guestbook_reward
-- (20261004064500) premia guestbook_posted/bonus_first_guestbook
-- sem distinguir parede própria — recado em si mesmo viraria farm
-- diário. Antes de aplicar, excluir profile_id = author_id da
-- recompensa (ou aceitar conscientemente com o teto diário).
drop policy if exists guestbook_entries_insert_friends on public.guestbook_entries;
create policy guestbook_entries_insert_friends on public.guestbook_entries for insert to authenticated
with check (
  author_id=(select auth.uid())
  and not public.is_user_suspended((select auth.uid()))
  and (
    profile_id=author_id
    or exists (
      select 1 from public.friendships f
      where f.status='accepted'
        and (
          (f.requester_id=guestbook_entries.author_id and f.addressee_id=guestbook_entries.profile_id)
          or
          (f.addressee_id=guestbook_entries.author_id and f.requester_id=guestbook_entries.profile_id)
        )
    )
  )
);

-- Anti-farm: recado na própria parede não premia (economia shadow).
create or replace function private.trg_avesso_guestbook_reward() returns trigger language plpgsql security definer set search_path='' as $$
declare v_day text; v_count integer;
begin
  if new.profile_id = new.author_id then return new; end if;
  v_day:=to_char(new.created_at at time zone 'UTC','YYYY-MM-DD');
  perform private.award_avesso_reward(new.author_id,'guestbook_posted','guestbook',new.id::text,jsonb_build_object('profile_id',new.profile_id),'guestbook_posted:'||new.author_id::text||':'||new.profile_id::text||':'||v_day);
  select count(*) into v_count from public.guestbook_entries g where g.author_id=new.author_id;
  if v_count=1 then perform private.award_avesso_reward(new.author_id,'bonus_first_guestbook','guestbook',new.id::text,'{}'::jsonb,'bonus_first_guestbook:'||new.author_id::text); end if;
  return new;
end;$$;
revoke all on function private.trg_avesso_guestbook_reward() from public,anon,authenticated;
