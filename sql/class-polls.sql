-- =====================================================================
-- Class polls (Class Material → Interactives): run this ONCE in Supabase:
--   Dashboard → SQL Editor → New query → paste this whole file → Run.
-- Safe to run again (it only creates what is missing / replaces functions and policies).
--
--  * The teacher opens a poll (a question with a few answers: a rating, how often, agree…).
--  * Students scan its QR code and tap an answer — no login; each phone has one vote and can change it while the poll is open.
--  * The teacher (the poll's owner) reads the votes in GGO, which draws them live on the slideshow's poll slide.
-- =====================================================================

create table if not exists public.poll_sessions (
  token       text primary key,
  owner       uuid not null default auth.uid(),
  question    text not null default '',
  options     jsonb not null default '[]'::jsonb,   -- ["Never", "Sometimes", …]
  open        boolean not null default true,
  created_at  timestamptz not null default now()
);
alter table public.poll_sessions enable row level security;
drop policy if exists poll_sessions_owner on public.poll_sessions;
create policy poll_sessions_owner on public.poll_sessions for all to authenticated
  using (owner = auth.uid()) with check (owner = auth.uid());
grant select, insert, update, delete on public.poll_sessions to authenticated;

create table if not exists public.poll_votes (
  token   text not null references public.poll_sessions(token) on delete cascade,
  voter   text not null,                 -- a random id kept on the student's phone
  choice  integer not null,
  at      timestamptz not null default now(),
  primary key (token, voter)
);
alter table public.poll_votes enable row level security;
drop policy if exists poll_votes_owner_read on public.poll_votes;
create policy poll_votes_owner_read on public.poll_votes for select to authenticated
  using (exists (select 1 from public.poll_sessions s where s.token = poll_votes.token and s.owner = auth.uid()));
drop policy if exists poll_votes_owner_delete on public.poll_votes;
create policy poll_votes_owner_delete on public.poll_votes for delete to authenticated
  using (exists (select 1 from public.poll_sessions s where s.token = poll_votes.token and s.owner = auth.uid()));
grant select, delete on public.poll_votes to authenticated;

-- The poll for the student page (null = no such poll).
create or replace function public.poll_info(p_token text, p_voter text default '') returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('question', s.question, 'options', s.options, 'open', s.open,
    'mine', (select v.choice from public.poll_votes v where v.token = s.token and v.voter = coalesce(p_voter, '')))
  from public.poll_sessions s where s.token = p_token
$$;
grant execute on function public.poll_info(text, text) to anon, authenticated;

-- A vote (or a changed vote) from a phone.
create or replace function public.poll_vote(p_token text, p_voter text, p_choice integer) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.poll_sessions;
begin
  select * into s from public.poll_sessions where token = p_token;
  if not found then return jsonb_build_object('status', 'gone'); end if;
  if not s.open then return jsonb_build_object('status', 'closed'); end if;
  if coalesce(length(p_voter), 0) < 8 or length(p_voter) > 64 then return jsonb_build_object('status', 'bad'); end if;
  if p_choice < 0 or p_choice >= jsonb_array_length(s.options) then return jsonb_build_object('status', 'bad'); end if;
  insert into public.poll_votes (token, voter, choice) values (p_token, p_voter, p_choice)
    on conflict (token, voter) do update set choice = excluded.choice, at = now();
  return jsonb_build_object('status', 'ok');
end $$;
grant execute on function public.poll_vote(text, text, integer) to anon, authenticated;
