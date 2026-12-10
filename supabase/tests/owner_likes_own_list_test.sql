-- An owner likes their own list whatever it is (20261210110000); nobody
-- else gains a like they did not have. Through the policy, as `rls_client`.
--
--   9e10…0a  the owner: one list private from the start, one that was public
--   9e10…0b  a fan who liked the second while it was public
--   9e10…0c  a stranger

insert into auth.users (id, email, raw_user_meta_data) values
 ('9e100000-0000-0000-0000-00000000000a', 'own-owner@x.com',    '{"handle":"ownowner"}'),
 ('9e100000-0000-0000-0000-00000000000b', 'own-fan@x.com',      '{"handle":"ownfan"}'),
 ('9e100000-0000-0000-0000-00000000000c', 'own-stranger@x.com', '{"handle":"ownstranger"}');

insert into public.collections (id, slug, owner_id) values
 ('9e100000-0000-0000-0000-0000000000c1', 'own-private', '9e100000-0000-0000-0000-00000000000a'),
 ('9e100000-0000-0000-0000-0000000000c2', 'own-was-public', '9e100000-0000-0000-0000-00000000000a');
update public.collections set is_public = true where id = '9e100000-0000-0000-0000-0000000000c2';

do $$
begin
  set local role rls_client;
  set local test.uid = '9e100000-0000-0000-0000-00000000000b';
  insert into public.collection_likes (collection_id, user_id) values
   ('9e100000-0000-0000-0000-0000000000c2', '9e100000-0000-0000-0000-00000000000b');
  reset role;
end $$;
update public.collections set is_public = false where id = '9e100000-0000-0000-0000-0000000000c2';

-- ── the owner likes the private list, takes it back, and likes it again ──
do $$
declare n int;
begin
  set local role rls_client;
  set local test.uid = '9e100000-0000-0000-0000-00000000000a';
  insert into public.collection_likes (collection_id, user_id) values
   ('9e100000-0000-0000-0000-0000000000c1', '9e100000-0000-0000-0000-00000000000a');
  select likes into n from public.collection_like_counts()
   where collection_id = '9e100000-0000-0000-0000-0000000000c1';
  assert n = 1, format('the owner should count 1 like on their private list, counted %s', n);
  delete from public.collection_likes
   where collection_id = '9e100000-0000-0000-0000-0000000000c1' and user_id = '9e100000-0000-0000-0000-00000000000a';
  insert into public.collection_likes (collection_id, user_id) values
   ('9e100000-0000-0000-0000-0000000000c1', '9e100000-0000-0000-0000-00000000000a');
  reset role;
end $$;

-- ── and the one that kept a like from when it was public: the count grows on it ──
do $$
declare n int;
begin
  set local role rls_client;
  set local test.uid = '9e100000-0000-0000-0000-00000000000a';
  insert into public.collection_likes (collection_id, user_id) values
   ('9e100000-0000-0000-0000-0000000000c2', '9e100000-0000-0000-0000-00000000000a');
  select likes into n from public.collection_like_counts()
   where collection_id = '9e100000-0000-0000-0000-0000000000c2';
  assert n = 2, format('the kept like and the owner''s should count 2, counted %s', n);
  reset role;
end $$;

-- ── nobody else: not a stranger, not the fan again, not the owner under another name ──
do $$
declare refused int := 0;
begin
  set local role rls_client;
  set local test.uid = '9e100000-0000-0000-0000-00000000000c';
  begin
    insert into public.collection_likes (collection_id, user_id) values
     ('9e100000-0000-0000-0000-0000000000c1', '9e100000-0000-0000-0000-00000000000c');
  exception when insufficient_privilege then refused := refused + 1;
  end;
  begin
    insert into public.collection_likes (collection_id, user_id) values
     ('9e100000-0000-0000-0000-0000000000c2', '9e100000-0000-0000-0000-00000000000c');
  exception when insufficient_privilege then refused := refused + 1;
  end;
  -- The owner, filing a like on their own list under the stranger's name.
  set local test.uid = '9e100000-0000-0000-0000-00000000000a';
  begin
    insert into public.collection_likes (collection_id, user_id) values
     ('9e100000-0000-0000-0000-0000000000c1', '9e100000-0000-0000-0000-00000000000c');
  exception when insufficient_privilege then refused := refused + 1;
  end;
  reset role;
  assert refused = 3, format('%s of 3 improper likes were refused', refused);
end $$;

select 'an owner likes their own list: ok' as result;
