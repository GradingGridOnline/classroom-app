-- =====================================================================
-- Attendance: students check in with their phones — run this ONCE in Supabase:
--   Dashboard → SQL Editor → New query → paste this whole file → Run.
-- Safe to run again later (it only creates what is missing / replaces functions and policies).
--
-- How it works
--  * The teacher (signed in) turns on phone check-in for a course: one link (a QR code to put up by the door).
--    Only the teacher can see or change their links and the check-ins (Row Level Security).
--  * GGO sends the link: who may check in (School IDs), the allowed networks (the school's addresses, e.g.
--    133.11.*  or  133.11.0.0/16), and each class's check-in time (from N minutes before it starts to M after).
--  * Phones never touch the tables. They call att_check_in with the link's code and a School ID.
--    The check is made HERE, on the server: the time, and the address the phone's request came from.
--    A check-in outside the time or from another network is refused — and still written down (time, address),
--    so the teacher can see who tried from where.
--  * Each phone keeps a random device code; check-ins record it, so one phone checking in several
--    students shows up for the teacher.
-- =====================================================================

create table if not exists public.att_checkin_links (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  token       text not null unique,
  title       text not null default '',
  people      jsonb not null default '[]'::jsonb, -- who may check in: [{ sid, name }]
  settings    jsonb not null default '{}'::jsonb, -- { networks: ["133.11.*", "2001:2f8:1c:*", "10.0.0.0/8"], windows: [{ s: sessionId, n: classNo, from, to, start }] }
  open        boolean not null default true,
  created_at  timestamptz not null default now()
);

create table if not exists public.att_checkins (
  id          uuid primary key default gen_random_uuid(),
  link_id     uuid not null references public.att_checkin_links(id) on delete cascade,
  school_id   text not null,
  name        text not null default '',
  session_id  text,                      -- the class it counts for (null: outside every check-in time)
  at          timestamptz not null default now(),
  ip          text,
  device      text not null default '',
  ok          boolean not null default false,
  reason      text not null default ''   -- '' (checked in) | 'off_network' | 'not_now'
);
create index if not exists att_checkins_link on public.att_checkins (link_id, at);

alter table public.att_checkin_links enable row level security;
alter table public.att_checkins enable row level security;
revoke all on public.att_checkin_links, public.att_checkins from anon, authenticated;
grant select, insert, update, delete on public.att_checkin_links to authenticated;
grant select, delete on public.att_checkins to authenticated;

drop policy if exists att_links_owner on public.att_checkin_links;
create policy att_links_owner on public.att_checkin_links for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
drop policy if exists att_checkins_owner on public.att_checkins;
create policy att_checkins_owner on public.att_checkins for all to authenticated
  using (exists (select 1 from public.att_checkin_links l where l.id = link_id and l.owner_id = auth.uid()));

-- ---------- helpers ----------

-- The address the request came from (as the API's proxy reports it).
create or replace function public._att_client_ip()
returns text
language plpgsql stable as $$
declare h json; v text;
begin
  begin h := current_setting('request.headers', true)::json; exception when others then h := null; end;
  if h is null then return null; end if;
  v := coalesce(nullif(h->>'cf-connecting-ip', ''), nullif(trim(split_part(coalesce(h->>'x-forwarded-for', ''), ',', 1)), ''), nullif(h->>'x-real-ip', ''));
  return nullif(trim(v), '');
end $$;

-- Is this address one of the allowed networks?  "133.11.*" / "133.11.52.*" (any number of parts after *),
-- "2001:2f8:1c:*" (IPv6), or a range "133.11.0.0/16".  No networks set = any network.
create or replace function public._att_ip_ok(p_ip text, p_nets jsonb)
returns boolean
language plpgsql immutable as $$
declare n text; pat text;
begin
  if p_nets is null or jsonb_typeof(p_nets) <> 'array' or jsonb_array_length(p_nets) = 0 then return true; end if;
  if p_ip is null or p_ip = '' then return false; end if;
  for n in select trim(x) from jsonb_array_elements_text(p_nets) x loop
    if n = '' then continue; end if;
    if position('/' in n) > 0 then
      begin
        if p_ip::inet <<= n::cidr then return true; end if;
      exception when others then null;
      end;
    elsif n ~ '^[0-9a-fA-F:.*]+$' then
      pat := '^' || replace(replace(n, '.', '\.'), '*', '[0-9a-fA-F:.]*') || '$';
      if p_ip ~* pat then return true; end if;
    end if;
  end loop;
  return false;
end $$;

-- ---------- phones ----------

-- The link's title and whether check-in is open now (null when the link is closed or unknown).
create or replace function public.att_info(p_token text)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare l att_checkin_links; w jsonb; nxt jsonb;
begin
  select * into l from att_checkin_links where token = trim(p_token);
  if not found or not l.open then return null; end if;
  select x into w from jsonb_array_elements(coalesce(l.settings->'windows', '[]'::jsonb)) x
    where now() between (x->>'from')::timestamptz and (x->>'to')::timestamptz limit 1;
  select x into nxt from jsonb_array_elements(coalesce(l.settings->'windows', '[]'::jsonb)) x
    where (x->>'from')::timestamptz > now() order by (x->>'from')::timestamptz limit 1;
  return jsonb_build_object('title', l.title, 'open_now', w is not null, 'closes', w->>'to', 'class', w->>'n',
    'next_from', nxt->>'from', 'next_class', nxt->>'n',
    'network_ok', public._att_ip_ok(public._att_client_ip(), l.settings->'networks'));
end $$;

-- Check in.  Returns { status: ok | already | bad_id | closed | not_now | off_network, … }
create or replace function public.att_check_in(p_token text, p_school_id text, p_device text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare l att_checkin_links; v_name text; w jsonb; v_ip text := public._att_client_ip(); v_sid text := trim(coalesce(p_school_id, ''));
        v_dev text := left(coalesce(p_device, ''), 64); prev att_checkins; nxt jsonb; tries integer;
begin
  select * into l from att_checkin_links where token = trim(p_token);
  if not found or not l.open then return jsonb_build_object('status', 'closed'); end if;
  select x->>'name' into v_name from jsonb_array_elements(l.people) x where lower(x->>'sid') = lower(v_sid) limit 1;
  if v_name is null then return jsonb_build_object('status', 'bad_id'); end if;
  select x into w from jsonb_array_elements(coalesce(l.settings->'windows', '[]'::jsonb)) x
    where now() between (x->>'from')::timestamptz and (x->>'to')::timestamptz limit 1;
  -- refused attempts are written down too (at most 20 a day for one student, so the log can't be flooded)
  select count(*) into tries from att_checkins where link_id = l.id and lower(school_id) = lower(v_sid) and not ok and at > now() - interval '1 day';
  if w is null then
    if tries < 20 then insert into att_checkins (link_id, school_id, name, session_id, ip, device, ok, reason) values (l.id, v_sid, v_name, null, v_ip, v_dev, false, 'not_now'); end if;
    select x into nxt from jsonb_array_elements(coalesce(l.settings->'windows', '[]'::jsonb)) x
      where (x->>'from')::timestamptz > now() order by (x->>'from')::timestamptz limit 1;
    return jsonb_build_object('status', 'not_now', 'name', v_name, 'next_from', nxt->>'from', 'next_class', nxt->>'n');
  end if;
  if not public._att_ip_ok(v_ip, l.settings->'networks') then
    if tries < 20 then insert into att_checkins (link_id, school_id, name, session_id, ip, device, ok, reason) values (l.id, v_sid, v_name, w->>'s', v_ip, v_dev, false, 'off_network'); end if;
    return jsonb_build_object('status', 'off_network', 'name', v_name, 'ip', v_ip);
  end if;
  select * into prev from att_checkins where link_id = l.id and lower(school_id) = lower(v_sid) and session_id = w->>'s' and ok limit 1;
  if found then return jsonb_build_object('status', 'already', 'name', v_name, 'at', prev.at, 'class', w->>'n'); end if;
  insert into att_checkins (link_id, school_id, name, session_id, ip, device, ok, reason) values (l.id, v_sid, v_name, w->>'s', v_ip, v_dev, true, '');
  return jsonb_build_object('status', 'ok', 'name', v_name, 'at', now(), 'class', w->>'n');
end $$;

-- The address this request comes from (the teacher's "add this network" button, and the phone page).
create or replace function public.att_my_ip()
returns text
language sql stable as $$ select public._att_client_ip(); $$;

grant execute on function public.att_info(text) to anon, authenticated;
grant execute on function public.att_check_in(text, text, text) to anon, authenticated;
grant execute on function public.att_my_ip() to anon, authenticated;
