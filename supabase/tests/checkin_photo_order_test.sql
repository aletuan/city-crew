-- The order of a check-in's photos (20261214090000): its owner's and the
-- desk's to change, nobody else's; every visible photo named once or the
-- whole list refused; a hidden photo left where it stands.
--
--   0d…0a  the owner     0d…0c  a stranger     0d…0e  the desk
--   0d…c1  the visit, with three photos (0d…b1, b2, b3) at 1, 2, 3

grant usage on schema public to rls_client;

insert into auth.users (id, email, raw_user_meta_data) values
 ('0dde0000-0000-0000-0000-00000000000a', 'po-a@x.com', '{"handle":"poowner"}'),
 ('0dde0000-0000-0000-0000-00000000000c', 'po-c@x.com', '{"handle":"postranger"}'),
 ('0dde0000-0000-0000-0000-00000000000e', 'anhlt1983@gmail.com', '{"handle":"podesk"}')
on conflict (id) do nothing;
insert into public.places (id, slug, city_id, is_published, review_status, name_en, categories) values
 ('0dde0000-0000-0000-0000-0000000000a1', 'po-cong', 'hanoi', true, 'approved', 'Cong Order', '{cafes}');
insert into public.checkins (id, user_id, place_id, city_id, audience, note) values
 ('0dde0000-0000-0000-0000-0000000000c1', '0dde0000-0000-0000-0000-00000000000a', '0dde0000-0000-0000-0000-0000000000a1', 'hanoi', 'public', 'three of them');
insert into public.checkin_photos (id, checkin_id, user_id, position, path, width, height, bytes)
select ('0dde0000-0000-0000-0000-0000000000b' || n)::uuid, '0dde0000-0000-0000-0000-0000000000c1',
       '0dde0000-0000-0000-0000-00000000000a', n,
       '0dde0000-0000-0000-0000-00000000000a/0dde0000-0000-0000-0000-0000000000c1/0dde0000-0000-0000-0000-0000000000b' || n || '.jpg',
       1200, 900, 1
from generate_series(1, 3) n;

-- As somebody: 'a', 'c' or 'e'.
create function public._po_as(who text) returns void
language plpgsql set search_path = public as $$
begin
  perform set_config('test.uid', '0dde0000-0000-0000-0000-00000000000' || who, true);
  perform set_config('test.jwt', case who when 'e' then '{"email": "anhlt1983@gmail.com"}'
                                          else format('{"email": "po-%s@x.com"}', who) end, true);
end $$;
grant execute on function public._po_as(text) to rls_client;

-- The photos' last hex digits in the order of their positions: '123'.
create function public._po_order() returns text
language sql set search_path = public as $$
  select string_agg(right(p.id::text, 1), '' order by p.position)
  from public.checkin_photos p where p.checkin_id = '0dde0000-0000-0000-0000-0000000000c1';
$$;

-- What an attempt answers: 'ok', or the refusal's words.
create function public._po_try(who text, ids text) returns text
language plpgsql set search_path = public as $$
declare why text := 'ok';
begin
  set local role rls_client;
  perform public._po_as(who);
  begin
    perform public.order_checkin_photos(
      '0dde0000-0000-0000-0000-0000000000c1',
      (select array_agg(('0dde0000-0000-0000-0000-0000000000b' || d)::uuid order by ord)
         from regexp_split_to_table(ids, '') with ordinality as t(d, ord) where d <> ''));
  exception when others then why := sqlerrm;
  end;
  reset role;
  return why;
end $$;

-- ── the owner: the third photo to the front, and a swap in one go ──
do $$
declare why text;
begin
  why := public._po_try('a', '312');
  assert why = 'ok', format('the owner was refused: %s', why);
  assert public._po_order() = '312', format('after 312 the order is %s', public._po_order());
  -- Two rows trading places is the statement the old constraint refused.
  why := public._po_try('a', '132');
  assert why = 'ok', format('a swap was refused: %s', why);
  assert public._po_order() = '132', format('after 132 the order is %s', public._po_order());
  -- The order it already has: nothing to write, and no error.
  why := public._po_try('a', '132');
  assert why = 'ok' and public._po_order() = '132', 'the same order again failed';
end $$;

-- ── a stranger and a guest: refused, and nothing moved ──
do $$
declare why text;
begin
  why := public._po_try('c', '123');
  assert why = 'photo:not_yours', format('a stranger: %s', why);
  assert public._po_order() = '132', 'a stranger moved a photo';
  set local role rls_client;
  perform set_config('test.uid', '', true);
  begin
    perform public.order_checkin_photos('0dde0000-0000-0000-0000-0000000000c1', array[]::uuid[]);
    why := 'ok';
  exception when others then why := sqlerrm;
  end;
  reset role;
  assert why = 'photo:not_yours', format('nobody: %s', why);
  -- A visit that does not exist reads the same as one that is not yours.
  set local role rls_client;
  perform public._po_as('a');
  begin
    perform public.order_checkin_photos('0dde0000-0000-0000-0000-0000000000ff', array[]::uuid[]);
    why := 'ok';
  exception when others then why := sqlerrm;
  end;
  reset role;
  assert why = 'photo:not_yours', format('no such visit: %s', why);
end $$;

-- ── the desk: anybody's ──
do $$
declare why text;
begin
  why := public._po_try('e', '213');
  assert why = 'ok', format('the desk was refused: %s', why);
  assert public._po_order() = '213', format('after the desk the order is %s', public._po_order());
end $$;

-- ── a list that is not the visit's photos, each once: refused whole ──
do $$
declare why text;
begin
  why := public._po_try('a', '21');
  assert why = 'photo:order', format('one left out: %s', why);
  why := public._po_try('a', '211');
  assert why = 'photo:order', format('one named twice: %s', why);
  why := public._po_try('a', '219');
  assert why = 'photo:order', format('a photo that is not the visit''s: %s', why);
  assert public._po_order() = '213', 'a refused list moved a photo';
end $$;

-- ── a hidden photo: not named, and left where it stands ──
do $$
declare why text;
begin
  -- 213: photo 1 is in the middle. Hidden, it keeps position 2 and the
  -- other two trade 1 and 3.
  update public.checkin_photos set hidden_at = now(), hidden_for = 'report'
   where id = '0dde0000-0000-0000-0000-0000000000b1';
  why := public._po_try('a', '123');
  assert why = 'photo:order', format('a hidden photo was named: %s', why);
  why := public._po_try('a', '32');
  assert why = 'ok', format('the two left were refused: %s', why);
  assert public._po_order() = '312', format('around a hidden photo the order is %s', public._po_order());
end $$;

-- ── the slots are still one photo each ──
do $$
declare why text := 'went through';
begin
  begin
    update public.checkin_photos set position = 1 where id = '0dde0000-0000-0000-0000-0000000000b2';
  exception when unique_violation then why := 'refused';
  end;
  assert why = 'refused', 'two photos took one position';
end $$;

-- ── a guest cannot call it at all ──
do $$
begin
  assert not has_function_privilege('anon', 'public.order_checkin_photos(uuid, uuid[])', 'execute'), 'anon may call it';
  assert has_function_privilege('authenticated', 'public.order_checkin_photos(uuid, uuid[])', 'execute'), 'a signed-in reader may not';
end $$;

drop function public._po_try(text, text);
drop function public._po_order();
drop function public._po_as(text);
delete from public.checkins where id = '0dde0000-0000-0000-0000-0000000000c1';
delete from public.places where id = '0dde0000-0000-0000-0000-0000000000a1';
select 'the order of a check-in''s photos: ok' as result;
