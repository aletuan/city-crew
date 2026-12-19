-- 20261219150000 reads the city's visits once. The shelf it answers is
-- the one it answered before, to the byte: every reader, every city
-- (`highlights_read_once_before.sql` took the old answers).

do $$
declare
  r record;
  now_ jsonb;
  n int := 0;
  cards int := 0;
begin
  for r in select * from public._fc_before loop
    set local role rls_client;
    perform set_config('test.uid', coalesce(r.reader::text, ''), true);
    now_ := public.featured_checkins(r.city);
    reset role;
    assert now_ = r.answer,
      format('the shelf changed for %s in %s: %s, was %s', r.reader, r.city, now_, r.answer);
    n := n + 1;
    cards := cards + jsonb_array_length(now_);
  end loop;
  -- A comparison of nothing with nothing passes too: the fixtures must
  -- have given it readers, cities and cards to compare.
  assert n >= 20, format('too few shelves compared: %s', n);
  assert cards >= 20, format('too few cards compared: %s', cards);
  -- The friend's place is in front for the friend and behind for a
  -- reader with no friend there: the fixture does what it was put in for.
  assert (select position('ro-friend' in answer::text) < position('ro-other' in answer::text)
            from public._fc_before where city = 'hue' and reader = 'f8fe0000-0000-0000-0000-000000000010'),
    'a friend''s place was not in front for the friend';
  assert (select position('ro-friend' in answer::text) > position('ro-other' in answer::text)
            from public._fc_before where city = 'hue' and reader = 'f8fe0000-0000-0000-0000-00000000000a'),
    'a friend''s place was in front for a reader who is no friend';
  -- More than one reader's shelf differs from another's (a block, a
  -- friend, a heart), or the readers were not being told apart.
  assert (select count(distinct answer) from public._fc_before where city = 'hanoi') > 1,
    'every reader was given the same Hanoi';
end $$;

drop table public._fc_before;

select 'the shelf, read once: ok' as result;
