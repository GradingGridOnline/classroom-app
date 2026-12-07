-- GradingGrid Online · Paper Grader: "AI feedback" box on the student upload form.
-- Run once in Supabase (SQL Editor), after sql/paper-uploads.sql. Safe to run again.

alter table public.paper_submissions add column if not exists feedback text not null default '';
grant select (feedback) on public.paper_submissions to authenticated; -- the teacher reads it (row policy: own links only)

-- Sign in: now also returns the AI feedback the student pasted before.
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
  return jsonb_build_object('status', 'ok', 'name', v_name, 'slot', s.slot, 'text', s.text, 'feedback', s.feedback,
    'photos', jsonb_array_length(s.photos), 'sent', s.submitted_at is not null, 'full_request', s.full_request,
    'settings', c.settings, 'title', c.title);
end $$;

-- Send with the AI feedback: the same checks as paper_submit, then stores the pasted feedback too.
create or replace function public.paper_send(p_token text, p_school_id text, p_slot text, p_text text, p_feedback text, p_paths jsonb, p_full boolean, p_keep boolean)
returns text
language plpgsql security definer set search_path = public as $$
declare r text; v_cid uuid;
begin
  r := public.paper_submit(p_token, p_school_id, p_slot, p_text, p_paths, p_full, p_keep);
  if r <> 'ok' then return r; end if;
  select id into v_cid from paper_collections where token = trim(p_token);
  update paper_submissions set feedback = left(coalesce(p_feedback, ''), 30000)
  where collection_id = v_cid and school_id = trim(p_school_id);
  return 'ok';
end $$;

grant execute on function public.paper_send(text, text, text, text, text, jsonb, boolean, boolean) to anon, authenticated;
