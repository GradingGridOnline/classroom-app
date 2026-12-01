-- =====================================================================
-- Quiz Game (live quiz on students' phones) — run this ONCE in Supabase:
--   Dashboard → SQL Editor → New query → paste this whole file → Run.
-- Safe to run again later (it only creates what is missing / replaces functions).
--
-- How it works
--  * The teacher (signed in) creates a game from a quiz and runs it from the big screen.
--    Only the teacher can see or change their games (Row Level Security).
--  * Phones never touch the tables. They call the game_* functions with the game code and,
--    after joining, a secret that only that phone knows. The answer key stays on the server
--    and is never sent to a phone before the answer is revealed.
--  * Answer times are measured by the server, so speed points can't be faked from a phone.
--  * Live updates: the big screen sends a tiny "something changed" message on a Realtime
--    broadcast channel; phones then ask game_state for the real state (so a fake message
--    can't change anyone's screen).
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.game_sessions (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  code        text not null unique,
  title       text not null default '',
  questions   jsonb not null default '[]'::jsonb, -- what phones may see: [{ type, text, choices: [..] }]
  keys        jsonb not null default '[]'::jsonb, -- private: [{ type: 'mc'|'multi', correct: [indexes] }]
  people      jsonb not null default '[]'::jsonb, -- who may join: [{ sid, name }]
  settings    jsonb not null default '{}'::jsonb, -- { time, scoring: 'speed'|'equal', points, names: 'nick'|'real', teams: [..], showText }
  phase       text not null default 'lobby',      -- lobby | question | reveal | board | end
  q           integer not null default -1,
  started_at  timestamptz,
  ends_at     timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.game_players (
  id          uuid primary key default gen_random_uuid(),
  session_id  uuid not null references public.game_sessions(id) on delete cascade,
  secret      text not null default encode(extensions.gen_random_bytes(16), 'hex'),
  school_id   text not null,
  name        text not null default '',
  nickname    text not null default '',
  team        text not null default '',
  score       integer not null default 0,
  kicked      boolean not null default false,
  joined_at   timestamptz not null default now(),
  unique (session_id, school_id)
);

create table if not exists public.game_answers (
  session_id  uuid not null references public.game_sessions(id) on delete cascade,
  player_id   uuid not null references public.game_players(id) on delete cascade,
  q           integer not null,
  choice      text not null,
  correct     boolean not null default false,
  points      integer not null default 0,
  ms          integer not null default 0,
  at          timestamptz not null default now(),
  primary key (session_id, player_id, q)
);

alter table public.game_sessions enable row level security;
alter table public.game_players  enable row level security;
alter table public.game_answers  enable row level security;

revoke all on public.game_sessions, public.game_players, public.game_answers from anon, authenticated;
grant select, insert, update, delete on public.game_sessions to authenticated;
-- the teacher sees players (never their secret), can rename or remove them, and can read answers
grant select (id, session_id, school_id, name, nickname, team, score, kicked, joined_at) on public.game_players to authenticated;
grant update (nickname, kicked) on public.game_players to authenticated;
grant delete on public.game_players to authenticated;
grant select, delete on public.game_answers to authenticated;

drop policy if exists game_sessions_owner on public.game_sessions;
create policy game_sessions_owner on public.game_sessions for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
drop policy if exists game_players_owner on public.game_players;
create policy game_players_owner on public.game_players for all to authenticated
  using (exists (select 1 from public.game_sessions s where s.id = session_id and s.owner_id = auth.uid()))
  with check (exists (select 1 from public.game_sessions s where s.id = session_id and s.owner_id = auth.uid()));
drop policy if exists game_answers_owner on public.game_answers;
create policy game_answers_owner on public.game_answers for all to authenticated
  using (exists (select 1 from public.game_sessions s where s.id = session_id and s.owner_id = auth.uid()))
  with check (exists (select 1 from public.game_sessions s where s.id = session_id and s.owner_id = auth.uid()));

create index if not exists game_players_session on public.game_players (session_id);
create index if not exists game_answers_session_q on public.game_answers (session_id, q);

-- ---------- phones ----------

-- Before joining: is this School ID allowed, and has it joined already (for a phone that reloaded)?
create or replace function public.game_check(p_code text, p_sid text)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare s game_sessions; pl game_players; v_name text;
begin
  select * into s from game_sessions where code = upper(trim(p_code));
  if not found or s.phase = 'end' then return jsonb_build_object('status', 'closed'); end if;
  select x->>'name' into v_name from jsonb_array_elements(s.people) x where x->>'sid' = trim(p_sid) limit 1;
  if v_name is null and jsonb_array_length(s.people) > 0 then return jsonb_build_object('status', 'bad_id'); end if;
  select * into pl from game_players where session_id = s.id and school_id = trim(p_sid);
  if found and pl.kicked then return jsonb_build_object('status', 'kicked'); end if;
  return jsonb_build_object('status', 'ok', 'title', s.title, 'name', coalesce(v_name, ''),
    'joined', pl.id is not null, 'nickname', coalesce(pl.nickname, ''), 'team', coalesce(pl.team, ''),
    'names', coalesce(s.settings->>'names', 'nick'), 'teams', coalesce(s.settings->'teams', '[]'::jsonb));
end $$;

-- Join (or rejoin) a game. Returns the phone's secret.
create or replace function public.game_join(p_code text, p_sid text, p_nick text, p_team text)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare s game_sessions; pl game_players; v_name text; v_nick text; v_team text;
begin
  select * into s from game_sessions where code = upper(trim(p_code));
  if not found or s.phase = 'end' then return jsonb_build_object('status', 'closed'); end if;
  select x->>'name' into v_name from jsonb_array_elements(s.people) x where x->>'sid' = trim(p_sid) limit 1;
  if v_name is null and jsonb_array_length(s.people) > 0 then return jsonb_build_object('status', 'bad_id'); end if;
  v_name := coalesce(v_name, '');
  v_nick := left(regexp_replace(trim(coalesce(p_nick, '')), '\s+', ' ', 'g'), 20);
  if coalesce(s.settings->>'names', 'nick') = 'real' then v_nick := left(coalesce(nullif(v_name, ''), trim(p_sid)), 40); end if;
  v_team := left(trim(coalesce(p_team, '')), 40);
  if jsonb_array_length(coalesce(s.settings->'teams', '[]'::jsonb)) > 0 and not (coalesce(s.settings->'teams', '[]'::jsonb) ? v_team) then
    return jsonb_build_object('status', 'bad_team');
  end if;
  select * into pl from game_players where session_id = s.id and school_id = trim(p_sid);
  if found and pl.kicked then return jsonb_build_object('status', 'kicked'); end if;
  if v_nick = '' then
    if found then v_nick := pl.nickname; else return jsonb_build_object('status', 'need_nick'); end if;
  end if;
  if exists (select 1 from game_players o where o.session_id = s.id and lower(o.nickname) = lower(v_nick)
             and o.school_id <> trim(p_sid) and not o.kicked) then
    return jsonb_build_object('status', 'nick_taken');
  end if;
  if found then
    update game_players set nickname = v_nick, team = case when v_team <> '' then v_team else team end
      where id = pl.id returning * into pl;
  else
    insert into game_players (session_id, school_id, name, nickname, team)
      values (s.id, trim(p_sid), v_name, v_nick, v_team) returning * into pl;
  end if;
  return jsonb_build_object('status', 'ok', 'secret', pl.secret, 'nickname', pl.nickname, 'team', pl.team);
end $$;

-- Where is the game now, and how am I doing? (The phone calls this whenever the big screen pokes it.)
create or replace function public.game_state(p_code text, p_secret text)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare s game_sessions; pl game_players; a game_answers; v_rank integer; v_q jsonb; v_out jsonb; v_n integer;
begin
  select * into s from game_sessions where code = upper(trim(p_code));
  if not found then return jsonb_build_object('status', 'closed'); end if;
  select * into pl from game_players where session_id = s.id and secret = p_secret;
  if not found then return jsonb_build_object('status', 'not_joined'); end if;
  if pl.kicked then return jsonb_build_object('status', 'kicked'); end if;
  select count(*) + 1 into v_rank from game_players o where o.session_id = s.id and not o.kicked and o.score > pl.score;
  select count(*) into v_n from game_players o where o.session_id = s.id and not o.kicked;
  v_out := jsonb_build_object('status', 'ok', 'title', s.title, 'phase', s.phase, 'q', s.q,
    'total', jsonb_array_length(s.questions), 'now', now(), 'started_at', s.started_at, 'ends_at', s.ends_at,
    'nickname', pl.nickname, 'team', pl.team, 'score', pl.score, 'rank', v_rank, 'players', v_n);
  if s.q >= 0 and s.q < jsonb_array_length(s.questions) and s.phase in ('question', 'reveal', 'board') then
    v_q := s.questions->s.q;
    if s.phase = 'question' then
      v_out := v_out || jsonb_build_object('question', jsonb_build_object('type', v_q->>'type', 'choices', v_q->'choices',
        'text', case when coalesce((s.settings->>'showText')::boolean, true) then v_q->>'text' else '' end));
    end if;
    select * into a from game_answers where session_id = s.id and player_id = pl.id and q = s.q;
    v_out := v_out || jsonb_build_object('answered', a.choice is not null);
    if s.phase in ('reveal', 'board') then
      v_out := v_out || jsonb_build_object('result', jsonb_build_object('choice', a.choice, 'correct', coalesce(a.correct, false),
        'points', coalesce(a.points, 0), 'key', s.keys->s.q->'correct', 'choices', v_q->'choices', 'type', v_q->>'type'));
    end if;
  end if;
  return v_out;
end $$;

-- Send an answer. Only the first answer to a question counts; the server decides right/wrong and the points.
create or replace function public.game_answer(p_code text, p_secret text, p_q integer, p_choice text)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare s game_sessions; pl game_players; v_key jsonb; v_pick integer[]; v_correct integer[]; v_ok boolean;
        v_ms integer; v_limit numeric; v_base integer; v_pts integer := 0; v_n integer;
begin
  select * into s from game_sessions where code = upper(trim(p_code));
  if not found then return jsonb_build_object('status', 'closed'); end if;
  select * into pl from game_players where session_id = s.id and secret = p_secret;
  if not found or pl.kicked then return jsonb_build_object('status', 'not_joined'); end if;
  if s.phase <> 'question' or s.q <> p_q or now() > s.ends_at + interval '1500 milliseconds' then
    return jsonb_build_object('status', 'too_late');
  end if;
  if exists (select 1 from game_answers where session_id = s.id and player_id = pl.id and q = p_q) then
    return jsonb_build_object('status', 'already');
  end if;
  v_n := jsonb_array_length(s.questions->p_q->'choices');
  begin
    select coalesce(array_agg(distinct x::integer order by x::integer), '{}') into v_pick
      from unnest(string_to_array(regexp_replace(coalesce(p_choice, ''), '\s', '', 'g'), ',')) x where x <> '';
  exception when others then return jsonb_build_object('status', 'bad_answer');
  end;
  if cardinality(v_pick) = 0 or exists (select 1 from unnest(v_pick) i where i < 0 or i >= v_n)
     or (s.questions->p_q->>'type' <> 'multi' and cardinality(v_pick) <> 1) then
    return jsonb_build_object('status', 'bad_answer');
  end if;
  v_key := s.keys->p_q->'correct';
  select coalesce(array_agg(x::integer order by x::integer), '{}') into v_correct from jsonb_array_elements_text(v_key) x;
  v_ok := v_pick = v_correct;
  v_ms := greatest(0, floor(extract(epoch from (now() - s.started_at)) * 1000))::integer;
  v_limit := greatest(1, extract(epoch from (s.ends_at - s.started_at)) * 1000);
  v_base := coalesce((s.settings->>'points')::integer, 1000);
  if v_ok then
    v_pts := case when coalesce(s.settings->>'scoring', 'speed') = 'equal' then v_base
                  else round(v_base * (1 - 0.5 * least(1, v_ms / v_limit))) end;
  end if;
  insert into game_answers (session_id, player_id, q, choice, correct, points, ms)
    values (s.id, pl.id, p_q, array_to_string(v_pick, ','), v_ok, v_pts, v_ms);
  if v_pts > 0 then update game_players set score = score + v_pts where id = pl.id; end if;
  return jsonb_build_object('status', 'ok');
end $$;

-- ---------- the big screen (signed-in teacher) ----------

-- Move the game on. Question timing uses the server clock.
create or replace function public.game_advance(p_id uuid, p_phase text, p_q integer)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare s game_sessions; v_time numeric;
begin
  select * into s from game_sessions where id = p_id and owner_id = auth.uid();
  if not found then raise exception 'Not your game'; end if;
  if p_phase not in ('lobby', 'question', 'reveal', 'board', 'end') then raise exception 'Bad phase'; end if;
  if p_phase = 'question' then
    if p_q < 0 or p_q >= jsonb_array_length(s.questions) then raise exception 'No such question'; end if;
    v_time := greatest(5, least(600, coalesce((s.settings->>'time')::numeric, 20)));
    update game_sessions set phase = 'question', q = p_q, started_at = now(),
      ends_at = now() + make_interval(secs => v_time), updated_at = now() where id = s.id returning * into s;
  else
    update game_sessions set phase = p_phase, q = coalesce(p_q, q),
      ends_at = case when phase = 'question' then least(ends_at, now()) else ends_at end, -- ending a question early closes it
      updated_at = now() where id = s.id returning * into s;
  end if;
  return jsonb_build_object('phase', s.phase, 'q', s.q, 'now', now(), 'started_at', s.started_at, 'ends_at', s.ends_at);
end $$;

revoke all on function public.game_check(text, text), public.game_join(text, text, text, text),
  public.game_state(text, text), public.game_answer(text, text, integer, text) from public;
grant execute on function public.game_check(text, text), public.game_join(text, text, text, text),
  public.game_state(text, text), public.game_answer(text, text, integer, text) to anon, authenticated;
revoke all on function public.game_advance(uuid, text, integer) from public, anon;
grant execute on function public.game_advance(uuid, text, integer) to authenticated;
