-- =====================================================================
-- Video Presentations: groups send their YouTube links by QR code — run this ONCE in Supabase:
--   Dashboard → SQL Editor → New query → paste this whole file → Run.
-- Safe to run again later (it only creates what is missing / replaces functions and policies).
--
-- How it works
--  * The teacher opens a "Video links" QR form (GGO stores its students: School ID, name, group).
--  * A student scans it, types their School ID and sees their group's current link (if any).
--    They paste a YouTube link and send it. One link per group: the latest one sent wins.
--  * Only School IDs on the form's list, in a group, can send; only YouTube links are accepted.
--  * The teacher (the form's owner) reads the links in GGO. Closing / deleting the form removes them.
-- =====================================================================

create table if not exists public.vid_forms (
  token       text primary key,
  owner       uuid not null default auth.uid(),
  title       text not null default '',
  people      jsonb not null default '[]'::jsonb,   -- [{ sid, name, group }]
  created_at  timestamptz not null default now()
);
alter table public.vid_forms enable row level security;
drop policy if exists vid_forms_owner on public.vid_forms;
create policy vid_forms_owner on public.vid_forms for all to authenticated
  using (owner = auth.uid()) with check (owner = auth.uid());
grant select, insert, update, delete on public.vid_forms to authenticated;

create table if not exists public.vid_links (
  token         text not null references public.vid_forms(token) on delete cascade,
  grp           text not null,
  url           text not null,
  video_id      text not null,
  respondent    text not null,          -- the School ID, without spaces, lower case
  name          text not null default '',
  submitted_at  timestamptz not null default now(),
  primary key (token, grp)
);
alter table public.vid_links enable row level security;
drop policy if exists vid_links_read on public.vid_links;
create policy vid_links_read on public.vid_links for select to authenticated
  using (exists (select 1 from public.vid_forms f where f.token = vid_links.token and f.owner = auth.uid()));
grant select on public.vid_links to authenticated;

create or replace function public._vid_norm(t text) returns text
language sql immutable as $$ select lower(regexp_replace(coalesce(t, ''), '\s', '', 'g')) $$;

-- The 11-character video id of a YouTube link, or null if it isn't one.
create or replace function public._vid_id(u text) returns text
language sql immutable as $$
  select case when coalesce(u, '') ~* '^(https?://)?([a-z0-9-]+\.)*(youtube\.com|youtu\.be|youtube-nocookie\.com)/'
    then substring(u from '(?:youtu\.be/|[?&]v=|/shorts/|/embed/|/live/|/v/)([A-Za-z0-9_-]{11})') end
$$;

-- The form page's title (null = no such form).
create or replace function public.vid_info(p_token text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('title', title) from public.vid_forms where token = p_token
$$;
grant execute on function public.vid_info(text) to anon, authenticated;

-- A student logs in: their name, group and the group's current link.
create or replace function public.vid_open(p_token text, p_school_id text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare who text := public._vid_norm(p_school_id); p jsonb; g text; l record;
begin
  if not exists (select 1 from public.vid_forms where token = p_token) then return jsonb_build_object('status', 'closed'); end if;
  select e into p from public.vid_forms f, jsonb_array_elements(f.people) e
   where f.token = p_token and who <> '' and public._vid_norm(e->>'sid') = who limit 1;
  if p is null then return jsonb_build_object('status', 'bad_id'); end if;
  g := nullif(p->>'group', '');
  if g is null then return jsonb_build_object('status', 'no_group', 'name', p->>'name'); end if;
  select url, name, submitted_at into l from public.vid_links where token = p_token and grp = g;
  return jsonb_build_object('status', 'ok', 'name', p->>'name', 'group', g,
    'link', case when l.url is null then null else jsonb_build_object('url', l.url, 'name', l.name, 'at', l.submitted_at) end);
end $$;
grant execute on function public.vid_open(text, text) to anon, authenticated;

-- A student sends their group's link (replacing the group's earlier one).
create or replace function public.vid_submit(p_token text, p_school_id text, p_url text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare who text := public._vid_norm(p_school_id); p jsonb; g text; vid text := public._vid_id(trim(p_url));
begin
  if not exists (select 1 from public.vid_forms where token = p_token) then return jsonb_build_object('status', 'closed'); end if;
  select e into p from public.vid_forms f, jsonb_array_elements(f.people) e
   where f.token = p_token and who <> '' and public._vid_norm(e->>'sid') = who limit 1;
  if p is null then return jsonb_build_object('status', 'bad_id'); end if;
  g := nullif(p->>'group', '');
  if g is null then return jsonb_build_object('status', 'no_group'); end if;
  if vid is null or length(p_url) > 500 then return jsonb_build_object('status', 'bad_url'); end if;
  insert into public.vid_links (token, grp, url, video_id, respondent, name)
    values (p_token, g, trim(p_url), vid, who, coalesce(p->>'name', ''))
    on conflict (token, grp) do update set url = excluded.url, video_id = excluded.video_id,
      respondent = excluded.respondent, name = excluded.name, submitted_at = now();
  return jsonb_build_object('status', 'ok', 'group', g);
end $$;
grant execute on function public.vid_submit(text, text, text) to anon, authenticated;
