-- =====================================================================
-- Presentation Calc QR forms: how many times each person may send answers — run this ONCE in Supabase:
--   Dashboard → SQL Editor → New query → paste this whole file → Run.
-- Safe to run again later (it only creates what is missing / replaces functions and the trigger).
--
-- How it works
--  * Each QR form can carry a limit ("Attempts" on its line in GGO; blank = unlimited). GGO sends it with
--    the form's questions (maxAttempts).
--  * Every time someone sends answers on a form, a counter for that person on that QR code goes up.
--    Once they have used all their attempts, the next send is refused ("attempts_used").
--  * The form page asks pres_attempts_left when someone logs in, so they're told straight away.
--  * A new QR code (Launch New QR Code) starts everyone's count again.
--  * Nobody reads or changes the counters directly (no policies): only these functions do.
-- =====================================================================

create table if not exists public.pres_attempts (
  token       text not null,
  respondent  text not null,          -- the School ID / name, without spaces, lower case
  n           integer not null default 0,
  primary key (token, respondent)
);
alter table public.pres_attempts enable row level security;

create or replace function public._pres_norm(t text) returns text
language sql immutable as $$ select lower(regexp_replace(coalesce(t, ''), '\s', '', 'g')) $$;

-- The form's limit, read from its stored questions (whichever column holds them), or null for no limit.
create or replace function public._pres_max_attempts(p_token text) returns integer
language plpgsql stable security definer set search_path = public as $$
declare rec jsonb; v text;
begin
  select to_jsonb(f) into rec from public.pres_forms f where f.token = p_token limit 1;
  if rec is null then return null; end if;
  select e.value->>'maxAttempts' into v
    from jsonb_each(rec) e
   where jsonb_typeof(e.value) = 'object' and e.value ? 'maxAttempts'
   limit 1;
  if v is null or v !~ '^[0-9]+$' or v::int <= 0 then return null; end if;
  return v::int;
end $$;

-- Counts each send; refuses one past the limit.
create or replace function public._pres_count_attempt() returns trigger
language plpgsql security definer set search_path = public as $$
declare mx integer; cur integer; who text := public._pres_norm(new.respondent);
begin
  mx := public._pres_max_attempts(new.token);
  insert into public.pres_attempts (token, respondent, n) values (new.token, who, 0)
    on conflict (token, respondent) do nothing;
  select n into cur from public.pres_attempts where token = new.token and respondent = who for update;
  if mx is not null and cur >= mx then
    raise exception 'attempts_used' using errcode = 'P0001';
  end if;
  update public.pres_attempts set n = n + 1 where token = new.token and respondent = who;
  return new;
end $$;

drop trigger if exists pres_count_attempt on public.pres_responses;
create trigger pres_count_attempt before insert on public.pres_responses
  for each row execute function public._pres_count_attempt();

-- How many more times this person may send answers on this form: -1 = no limit.
create or replace function public.pres_attempts_left(p_token text, p_school_id text) returns integer
language plpgsql stable security definer set search_path = public as $$
declare mx integer; cur integer;
begin
  mx := public._pres_max_attempts(p_token);
  if mx is null then return -1; end if;
  select n into cur from public.pres_attempts where token = p_token and respondent = public._pres_norm(p_school_id);
  return greatest(0, mx - coalesce(cur, 0));
end $$;

grant execute on function public.pres_attempts_left(text, text) to anon, authenticated;
