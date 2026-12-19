-- What `featured_checkins` answers before 20261219150000, for every
-- reader the tests have made (and no reader at all) in every city with
-- a visit: held for `highlights_read_once_test.sql` to set the new
-- answers against.

-- Two places in Hue the same day back, a person each, with words and
-- no hearts: only a friend's visit puts one before the other. Dan is
-- the reader f8fe…10's friend and went first; Eve went four hours
-- later, so to everyone else hers is the place in front.
insert into public.places (id, slug, city_id, is_published, review_status, name_en, categories) values
 ('f6fe0000-0000-0000-0000-0000000000a1', 'ro-friend', 'hue', true, 'approved', 'Friend', '{eats}'),
 ('f6fe0000-0000-0000-0000-0000000000a2', 'ro-other', 'hue', true, 'approved', 'Other', '{eats}');
insert into public.checkins (id, user_id, place_id, city_id, at, note, audience) values
 ('f6fe0000-0000-0000-0000-0000000000c1', 'f8fe0000-0000-0000-0000-00000000000d', 'f6fe0000-0000-0000-0000-0000000000a1', 'hue', now() - interval '3 days 5 hours', 'A friend was here.', 'public'),
 ('f6fe0000-0000-0000-0000-0000000000c2', 'f8fe0000-0000-0000-0000-00000000000e', 'f6fe0000-0000-0000-0000-0000000000a2', 'hue', now() - interval '3 days 1 hour', 'Somebody was here.', 'public');

create table public._fc_before (reader uuid, city text, answer jsonb);

do $$
declare
  r record;
  j jsonb;
begin
  for r in
    select u.id as reader, c.city
      from (select id from public.profiles union all select null) u,
           (select distinct city_id as city from public.checkins) c
  loop
    set local role rls_client;
    perform set_config('test.uid', coalesce(r.reader::text, ''), true);
    j := public.featured_checkins(r.city);
    reset role;
    insert into public._fc_before values (r.reader, r.city, j);
  end loop;
end $$;
