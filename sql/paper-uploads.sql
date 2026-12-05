-- =====================================================================
-- Paper Grader: student uploads (photos of a worksheet + a typed paragraph) — run this ONCE in Supabase:
--   Dashboard → SQL Editor → New query → paste this whole file → Run.
-- Safe to run again later (it only creates what is missing / replaces functions and policies).
--
-- How it works
--  * The teacher (signed in) opens an upload link (a QR code) for one paper. Only the teacher can see
--    or change their links and what students sent (Row Level Security).
--  * Phones never touch the tables. They call the paper_* functions with the link's code and their
--    School ID. paper_open gives each student a private "slot"; photos can only be uploaded into
--    <code>/<slot>/… of an open link (a storage policy checks this), as images, at most 15 MB each.
--  * Photos wait in the private "paper-uploads" storage bucket until the teacher's GGO moves them to the
--    teacher's own Google Drive, then they are deleted here.
--  * The teacher can ask one student for a full-quality photo; the student's page shows the request,
--    and the next photo that student sends is not shrunk.
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.paper_collections (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  token       text not null unique,
  title       text not null default '',
  people      jsonb not null default '[]'::jsonb, -- who may send: [{ sid, name }]
  settings    jsonb not null default '{}'::jsonb, -- { text: bool, photos: bool, maxPhotos: int, prompt: text }
  open        boolean not null default true,
  created_at  timestamptz not null default now()
);

create table if not exists public.paper_submissions (
  id            uuid primary key default gen_random_uuid(),
  collection_id uuid not null references public.paper_collections(id) on delete cascade,
  school_id     text not null,
  name          text not null default '',
  slot          text not null default encode(extensions.gen_random_bytes(12), 'hex'),
  text          text not null default '',
  photos        jsonb not null default '[]'::jsonb, -- [{ path, full, at }] while waiting here; { drive, name, full, at } once in the teacher's Drive
  full_request  boolean not null default false,     -- the teacher asked for a full-quality photo
  submitted_at  timestamptz,
  updated_at    timestamptz not null default now(),
  unique (collection_id, school_id)
);

alter table public.paper_collections enable row level security;
alter table public.paper_submissions enable row level security;
revoke all on public.paper_collections, public.paper_submissions from anon, authenticated;
grant select, insert, update, delete on public.paper_collections to authenticated;
grant select (id, collection_id, school_id, name, text, photos, full_request, submitted_at, updated_at) on public.paper_submissions to authenticated;
grant update (photos, full_request) on public.paper_submissions to authenticated;
grant delete on public.paper_submissions to authenticated;

drop policy if exists paper_collections_owner on public.paper_collections;
create policy paper_collections_owner on public.paper_collections for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
drop policy if exists paper_submissions_owner on public.paper_submissions;
create policy paper_submissions_owner on public.paper_submissions for all to authenticated
  using (exists (select 1 from public.paper_collections c where c.id = collection_id and c.owner_id = auth.uid()))
  with check (exists (select 1 from public.paper_collections c where c.id = collection_id and c.owner_id = auth.uid()));
create index if not exists paper_submissions_collection on public.paper_submissions (collection_id);

-- ---------- phones ----------

-- The link's title and what it asks for (null when the link is closed or unknown).
create or replace function public.paper_info(p_token text)
returns jsonb
language sql security definer set search_path = public as $$
  select jsonb_build_object('title', c.title, 'settings', c.settings)
  from paper_collections c where c.token = trim(p_token) and c.open;
$$;

-- Sign in with a School ID: the student's name, what they sent before, their upload slot, and whether
-- the teacher asked for a full-quality photo.
create or replace function public.paper_open(p_token text, p_school_id text)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare c paper_collections; s paper_submissions; v_name text;
begin
  select * into c from paper_collections where token = trim(p_token);
  if not found or not c.open then return jsonb_build_object('status', 'closed'); end if;
  select x->>'name' into v_name from jsonb_array_elements(c.people) x where x->>'sid' = trim(p_school_id) limit 1;
  if v_name is null then return jsonb_build_object('status', 'bad_id'); end if;
  insert into paper_submissions (collection_id, school_id, name) values (c.id, trim(p_school_id), v_name)
    on conflict (collection_id, school_id) do update set name = excluded.name
    returning * into s;
  return jsonb_build_object('status', 'ok', 'name', v_name, 'slot', s.slot, 'text', s.text,
    'photos', jsonb_array_length(s.photos), 'sent', s.submitted_at is not null, 'full_request', s.full_request,
    'settings', c.settings, 'title', c.title);
end $$;

-- Send (or send again): the typed text and the photos just uploaded into the student's slot.
-- p_paths empty + p_keep true keeps the photos sent before (only the text changes).
create or replace function public.paper_submit(p_token text, p_school_id text, p_slot text, p_text text, p_paths jsonb, p_full boolean, p_keep boolean)
returns text
language plpgsql security definer set search_path = public as $$
declare c paper_collections; s paper_submissions; v_max integer; v_n integer; v_new jsonb := '[]'::jsonb; p text;
begin
  select * into c from paper_collections where token = trim(p_token);
  if not found or not c.open then return 'closed'; end if;
  select * into s from paper_submissions where collection_id = c.id and school_id = trim(p_school_id);
  if not found then return 'bad_id'; end if;
  if s.slot <> coalesce(p_slot, '') then return 'bad_slot'; end if;
  if jsonb_typeof(coalesce(p_paths, '[]'::jsonb)) <> 'array' then return 'bad_photos'; end if;
  v_max := greatest(1, least(10, coalesce((c.settings->>'maxPhotos')::integer, 4)));
  v_n := jsonb_array_length(coalesce(p_paths, '[]'::jsonb));
  if v_n > v_max then return 'too_many'; end if;
  for p in select jsonb_array_elements_text(coalesce(p_paths, '[]'::jsonb)) loop
    if split_part(p, '/', 1) <> c.token or split_part(p, '/', 2) <> s.slot then return 'bad_photos'; end if;
    v_new := v_new || jsonb_build_array(jsonb_build_object('path', p, 'full', coalesce(p_full, false) and s.full_request, 'at', now()));
  end loop;
  update paper_submissions set
    text = left(coalesce(p_text, ''), 20000),
    photos = case when v_n = 0 and coalesce(p_keep, true) then photos else v_new end,
    full_request = case when v_n > 0 and coalesce(p_full, false) then false else full_request end,
    submitted_at = now(), updated_at = now()
  where id = s.id;
  return 'ok';
end $$;

grant execute on function public.paper_info(text) to anon, authenticated;
grant execute on function public.paper_open(text, text) to anon, authenticated;
grant execute on function public.paper_submit(text, text, text, text, jsonb, boolean, boolean) to anon, authenticated;

-- ---------- photo storage (private bucket) ----------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('paper-uploads', 'paper-uploads', false, 15728640, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- A phone may upload only into <code>/<its slot>/<name>.jpg|png|webp of an open link.
create or replace function public.paper_upload_ok(p_name text)
returns boolean
language sql stable security definer set search_path = public as $$
  select p_name ~ '^[A-Za-z0-9]+/[a-f0-9]+/[A-Za-z0-9_-]+\.(jpg|jpeg|png|webp)$'
     and exists (select 1 from paper_submissions s join paper_collections c on c.id = s.collection_id
                 where c.open and c.token = split_part(p_name, '/', 1) and s.slot = split_part(p_name, '/', 2));
$$;
-- The teacher may read and delete the photos of their own links.
create or replace function public.paper_owns(p_name text)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from paper_collections c where c.token = split_part(p_name, '/', 1) and c.owner_id = auth.uid());
$$;
grant execute on function public.paper_upload_ok(text) to anon, authenticated;
grant execute on function public.paper_owns(text) to authenticated;

drop policy if exists paper_uploads_insert on storage.objects;
create policy paper_uploads_insert on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'paper-uploads' and public.paper_upload_ok(name));
drop policy if exists paper_uploads_read on storage.objects;
create policy paper_uploads_read on storage.objects for select to authenticated
  using (bucket_id = 'paper-uploads' and public.paper_owns(name));
drop policy if exists paper_uploads_delete on storage.objects;
create policy paper_uploads_delete on storage.objects for delete to authenticated
  using (bucket_id = 'paper-uploads' and public.paper_owns(name));
