-- =====================================================================
-- Paper Grader: several textboxes and photo boxes on the student upload form — run this ONCE in Supabase,
-- after sql/paper-uploads.sql:  Dashboard → SQL Editor → New query → paste this whole file → Run.
-- Safe to run again later (it only replaces functions).
--
-- What it changes
--  * The phone sends every textbox together (as JSON in the text column), with room for up to 200,000
--    characters instead of 20,000.
--  * Each photo is kept with the photo box it was taken for. Sending new photos for one box replaces only
--    that box's photos; the other boxes' photos stay.
--  * The form asks for up to 10 photos in all (every photo box's pages together).
--  * paper_info says the server can do this ('v': 2), so the form knows to use it.
-- =====================================================================

-- The link's title and what it asks for (null when the link is closed or unknown); v 2 = boxes.
create or replace function public.paper_info(p_token text)
returns jsonb
language sql security definer set search_path = public as $$
  select jsonb_build_object('title', c.title, 'settings', c.settings, 'v', 2)
  from paper_collections c where c.token = trim(p_token) and c.open;
$$;

-- Sign in: as before, plus how many photos the student already sent for each photo box ('boxes': { box: n }).
create or replace function public.paper_open(p_token text, p_school_id text)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare c paper_collections; s paper_submissions; v_name text; v_boxes jsonb;
begin
  select * into c from paper_collections where token = trim(p_token);
  if not found or not c.open then return jsonb_build_object('status', 'closed'); end if;
  select x->>'name' into v_name from jsonb_array_elements(c.people) x where x->>'sid' = trim(p_school_id) limit 1;
  if v_name is null then return jsonb_build_object('status', 'bad_id'); end if;
  insert into paper_submissions (collection_id, school_id, name) values (c.id, trim(p_school_id), v_name)
    on conflict (collection_id, school_id) do update set name = excluded.name
    returning * into s;
  select coalesce(jsonb_object_agg(b, n), '{}'::jsonb) into v_boxes
    from (select coalesce(x->>'box', '') as b, count(*) as n from jsonb_array_elements(s.photos) x group by 1) t;
  return jsonb_build_object('status', 'ok', 'name', v_name, 'slot', s.slot, 'text', s.text,
    'feedback', coalesce(to_jsonb(s)->>'feedback', ''), -- (only if sql/paper-uploads-feedback.sql was run)
    'photos', jsonb_array_length(s.photos), 'boxes', v_boxes, 'sent', s.submitted_at is not null,
    'full_request', s.full_request, 'settings', c.settings, 'title', c.title, 'v', 2);
end $$;

-- Send (or send again): every textbox (p_text, JSON) and the photos just uploaded, each with its box:
-- p_photos = [{ "path": "<code>/<slot>/<box>__<random>.jpg", "box": "<box id>" }]. Photos of a box that gets
-- new photos are replaced; the other boxes keep theirs.
create or replace function public.paper_submit_boxes(p_token text, p_school_id text, p_slot text, p_text text, p_photos jsonb, p_full boolean)
returns text
language plpgsql security definer set search_path = public as $$
declare c paper_collections; s paper_submissions; v_max integer; v_new jsonb := '[]'::jsonb; v_keep jsonb; v_boxes text[]; x jsonb; p text;
begin
  select * into c from paper_collections where token = trim(p_token);
  if not found or not c.open then return 'closed'; end if;
  select * into s from paper_submissions where collection_id = c.id and school_id = trim(p_school_id);
  if not found then return 'bad_id'; end if;
  if s.slot <> coalesce(p_slot, '') then return 'bad_slot'; end if;
  if jsonb_typeof(coalesce(p_photos, '[]'::jsonb)) <> 'array' then return 'bad_photos'; end if;
  v_max := greatest(1, least(10, coalesce((c.settings->>'maxPhotos')::integer, 4)));
  select coalesce(array_agg(distinct e->>'box'), '{}') into v_boxes from jsonb_array_elements(coalesce(p_photos, '[]'::jsonb)) e;
  for x in select * from jsonb_array_elements(coalesce(p_photos, '[]'::jsonb)) loop
    p := x->>'path';
    if p is null or split_part(p, '/', 1) <> c.token or split_part(p, '/', 2) <> s.slot then return 'bad_photos'; end if;
    v_new := v_new || jsonb_build_array(jsonb_build_object('path', p, 'box', coalesce(x->>'box', ''), 'full', coalesce(p_full, false) and s.full_request, 'at', now()));
  end loop;
  -- the photos of the other boxes stay (a photo sent before boxes existed belongs to the first photo box)
  select coalesce(jsonb_agg(e), '[]'::jsonb) into v_keep from jsonb_array_elements(s.photos) e
   where not (coalesce(nullif(e->>'box', ''), c.settings->'shots'->0->>'id', '') = any (v_boxes));
  if jsonb_array_length(v_keep) + jsonb_array_length(v_new) > v_max then return 'too_many'; end if;
  update paper_submissions set
    text = left(coalesce(p_text, ''), 200000),
    photos = v_keep || v_new,
    full_request = case when jsonb_array_length(v_new) > 0 and coalesce(p_full, false) then false else full_request end,
    submitted_at = now(), updated_at = now()
  where id = s.id;
  return 'ok';
end $$;

grant execute on function public.paper_info(text) to anon, authenticated;
grant execute on function public.paper_open(text, text) to anon, authenticated;
grant execute on function public.paper_submit_boxes(text, text, text, text, jsonb, boolean) to anon, authenticated;
