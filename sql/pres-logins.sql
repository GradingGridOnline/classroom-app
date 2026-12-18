-- =====================================================================
-- Presentation Calc QR forms: who has logged in — run this ONCE in Supabase:
--   Dashboard → SQL Editor → New query → paste this whole file → Run.
-- Safe to run again later (it only creates what is missing / replaces functions and policies).
--
-- How it works
--  * When someone logs in on a QR form (their School ID is accepted), the form page calls pres_login_mark.
--    It records that School ID on that QR code: first login, last login and how many times.
--  * Only School IDs on the form's own list are recorded, so nobody can add made-up names.
--  * The teacher's "Logins" button (on the Audience form's Responses line) reads them. Only signed-in users can
--    read them, and only for QR forms they can see themselves (the same as the form's answers).
--  * Closing the QR code (or deleting the form) removes its logins too.
-- =====================================================================

create table if not exists public.pres_logins (
  token       text not null,
  respondent  text not null,          -- the School ID, without spaces, lower case
  first_at    timestamptz not null default now(),
  last_at     timestamptz not null default now(),
  n           integer not null default 1,
  primary key (token, respondent)
);
alter table public.pres_logins enable row level security;

create or replace function public._pres_norm(t text) returns text
language sql immutable as $$ select lower(regexp_replace(coalesce(t, ''), '\s', '', 'g')) $$;

-- Called by the form page after a successful login. Returns true when it was recorded.
create or replace function public.pres_login_mark(p_token text, p_school_id text) returns boolean
language plpgsql security definer set search_path = public as $$
declare who text := public._pres_norm(p_school_id);
begin
  if who = '' then return false; end if;
  if not exists (
    select 1 from public.pres_forms f, jsonb_array_elements(coalesce(f.people, '[]'::jsonb)) p
     where f.token = p_token and public._pres_norm(p->>'sid') = who
  ) then return false; end if;
  insert into public.pres_logins (token, respondent) values (p_token, who)
    on conflict (token, respondent) do update set last_at = now(), n = public.pres_logins.n + 1;
  return true;
end $$;
grant execute on function public.pres_login_mark(text, text) to anon, authenticated;

-- The teacher reads the logins of a QR form they can see.
drop policy if exists pres_logins_read on public.pres_logins;
create policy pres_logins_read on public.pres_logins for select to authenticated
  using (exists (select 1 from public.pres_forms f where f.token = pres_logins.token));
grant select on public.pres_logins to authenticated;

-- A closed / deleted QR form takes its logins with it.
create or replace function public._pres_logins_cleanup() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from public.pres_logins where token = old.token;
  return old;
end $$;
drop trigger if exists pres_logins_cleanup on public.pres_forms;
create trigger pres_logins_cleanup after delete on public.pres_forms
  for each row execute function public._pres_logins_cleanup();
