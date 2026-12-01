-- A check-in at a place the desk has not reviewed
-- (`20261201100000_checkin_pending_place.sql`, N5 of
-- docs/profile-create-plan.md): its owner reads it back marked pending;
-- a friend, a stranger, the place's guest reviews and Explore's shelf do
-- not have it — and all of them do the moment the desk approves the
-- place. A place that is off the catalog for any other reason is not
-- "pending": the owner is not handed it either.
--
--   f5ce…0a  the visitor, who added the place
--   f5ce…0b  a friend
--   f5ce…0c  a stranger
--   f5ce…a1  pn-wait     pending, unpublished: what an import leaves
--   f5ce…a2  pn-open     approved and published: the control
--   f5ce…a3  pn-flagged  flagged by the desk
--   f5ce…a4  pn-pulled   approved once, unpublished since
--
-- Every visit is public, written and an hour or so old, so nothing but
-- the place keeps it off a friend's page, the reviews or the shelf.

grant usage on schema public to rls_client, anon;

insert into auth.users (id, email, raw_user_meta_data) values
 ('f5ce0000-0000-0000-0000-00000000000a', 'pn-a@x.com', '{"handle":"pnann"}'),
 ('f5ce0000-0000-0000-0000-00000000000b', 'pn-b@x.com', '{"handle":"pnbao"}'),
 ('f5ce0000-0000-0000-0000-00000000000c', 'pn-c@x.com', '{"handle":"pnchi"}');
insert into public.places (id, slug, city_id, is_published, review_status, name_en, categories) values
 ('f5ce0000-0000-0000-0000-0000000000a1', 'pn-wait',    'hue', false, 'pending',  'Wait',    '{cafes}'),
 ('f5ce0000-0000-0000-0000-0000000000a2', 'pn-open',    'hue', true,  'approved', 'Open',    '{cafes}'),
 ('f5ce0000-0000-0000-0000-0000000000a3', 'pn-flagged', 'hue', false, 'flagged',  'Flagged', '{cafes}'),
 ('f5ce0000-0000-0000-0000-0000000000a4', 'pn-pulled',  'hue', false, 'approved', 'Pulled',  '{cafes}');
insert into public.friendships (requester, addressee, status) values
 ('f5ce0000-0000-0000-0000-00000000000a', 'f5ce0000-0000-0000-0000-00000000000b', 'accepted');
insert into public.checkins (id, user_id, place_id, city_id, at, note, audience) values
 ('f5ce0000-0000-0000-0000-0000000000c1', 'f5ce0000-0000-0000-0000-00000000000a', 'f5ce0000-0000-0000-0000-0000000000a1', 'hue', now() - interval '1 hour',  'First here.', 'public'),
 ('f5ce0000-0000-0000-0000-0000000000c2', 'f5ce0000-0000-0000-0000-00000000000a', 'f5ce0000-0000-0000-0000-0000000000a2', 'hue', now() - interval '2 hours', 'Known place.', 'public'),
 ('f5ce0000-0000-0000-0000-0000000000c3', 'f5ce0000-0000-0000-0000-00000000000a', 'f5ce0000-0000-0000-0000-0000000000a3', 'hue', now() - interval '3 hours', 'Flagged one.', 'public'),
 ('f5ce0000-0000-0000-0000-0000000000c4', 'f5ce0000-0000-0000-0000-00000000000a', 'f5ce0000-0000-0000-0000-0000000000a4', 'hue', now() - interval '4 hours', 'Pulled one.', 'public');

-- A person's page as one reader gets it: "slug" per row, with a "?" on
-- one sent as pending, in the order returned.
create function public._pn_page(as_user text, person text) returns text
language plpgsql set search_path = public as $$
declare out text;
begin
  set local role rls_client;
  perform set_config('test.uid', as_user, true);
  select coalesce(string_agg(r.place_slug || (case when r.pending then '?' else '' end), ' ; '), '')
    into out
    from public.person_checkins(person::uuid) r;
  reset role;
  return out;
end $$;

-- The slugs of this file's places on Explore's shelf for Huế, and the
-- handles reviewing one place — as one reader gets them.
create function public._pn_shelf(as_user text) returns text
language plpgsql set search_path = public as $$
declare out text;
begin
  set local role rls_client;
  perform set_config('test.uid', as_user, true);
  select coalesce(string_agg(v ->> 'place_slug', ' ; ' order by v ->> 'place_slug'), '')
    into out
    from jsonb_array_elements(public.featured_checkins('hue')) v
   where v ->> 'place_slug' like 'pn-%';
  reset role;
  return out;
end $$;
create function public._pn_reviews(as_user text, slug text) returns text
language plpgsql set search_path = public as $$
declare j jsonb; out text;
begin
  set local role rls_client;
  perform set_config('test.uid', as_user, true);
  j := public.place_guest_reviews(slug);
  reset role;
  if j is null then return 'no place'; end if;
  select coalesce(string_agg(v ->> 'handle', ' ; '), '') into out from jsonb_array_elements(j -> 'visits') v;
  return out;
end $$;

do $$
declare
  a constant text := 'f5ce0000-0000-0000-0000-00000000000a';
  b constant text := 'f5ce0000-0000-0000-0000-00000000000b';
  c constant text := 'f5ce0000-0000-0000-0000-00000000000c';
  got text;
begin
  -- Its owner: the visit at the unreviewed place, marked, first because
  -- it is the newest; the known place unmarked; and neither of the two
  -- places that are off the catalog without waiting for anything.
  got := public._pn_page(a, a);
  assert got = 'pn-wait? ; pn-open', format('the owner reads the pending visit, marked: %s', got);

  -- A friend and a stranger: a public visit, and still not theirs.
  got := public._pn_page(b, a);
  assert got = 'pn-open', format('a friend is not sent a visit at an unreviewed place: %s', got);
  got := public._pn_page(c, a);
  assert got = 'pn-open', format('nor is a stranger: %s', got);

  -- Explore's shelf and the place's own reviews — for its owner too, so
  -- neither is a way round the page.
  got := public._pn_shelf(c);
  assert got = 'pn-open', format('the shelf has no unreviewed place: %s', got);
  got := public._pn_shelf(a);
  assert got = 'pn-open', format('not for the visitor either: %s', got);
  got := public._pn_reviews(c, 'pn-wait');
  assert got = 'no place', format('an unreviewed place has no reviews to read: %s', got);
  got := public._pn_reviews(a, 'pn-wait');
  assert got = 'no place', format('nor for the one who wrote one: %s', got);
  got := public._pn_reviews(c, 'pn-open');
  assert got = 'pnann', format('the control has its review: %s', got);

  -- Pending and published at once is still not approved: the owner's,
  -- marked, and nobody else's.
  update public.places set is_published = true where slug = 'pn-wait';
  got := public._pn_page(a, a);
  assert got = 'pn-wait? ; pn-open', format('published without a review is still pending: %s', got);
  got := public._pn_page(b, a);
  assert got = 'pn-open', format('and still not a friend''s: %s', got);

  -- The desk approves it: the mark goes, and everybody has the visit.
  update public.places set review_status = 'approved' where slug = 'pn-wait';
  got := public._pn_page(a, a);
  assert got = 'pn-wait ; pn-open', format('approved, the mark is gone: %s', got);
  got := public._pn_page(b, a);
  assert got = 'pn-wait ; pn-open', format('approved, a friend reads it: %s', got);
  got := public._pn_page(c, a);
  assert got = 'pn-wait ; pn-open', format('approved, a stranger reads the public visit: %s', got);
  got := public._pn_shelf(c);
  assert got = 'pn-open ; pn-wait', format('approved, it is on the shelf: %s', got);
  got := public._pn_reviews(c, 'pn-wait');
  assert got = 'pnann', format('approved, its review is read: %s', got);
end $$;

drop function public._pn_page(text, text);
drop function public._pn_shelf(text);
drop function public._pn_reviews(text, text);
delete from public.checkins where id::text like 'f5ce0000-%';
delete from public.places where id::text like 'f5ce0000-%';
delete from auth.users where id::text like 'f5ce0000-%';
