-- The owner of a list may like it whatever it is: public, shared with
-- friends, or private (owner, 10 Dec 2026).
--
-- ── what was, and what was asked ──
--
-- Since 20261117233000 an owner could like their own list while it was
-- public or shared with at least one friend, and not while it was
-- shared with nobody: "only its owner can open it, and a heart only you
-- can press is a count of yourself."
--
-- On the page that made three states of one row. A private list with no
-- likes had no heart at all; a private list that kept likes from when
-- it was public had a grey figure that could not be pressed; a public
-- or shared one had the heart. Nothing on the card said why, and the
-- heart's place in its row — the last mark, at the card's edge, since
-- this day — was empty on some of your own lists and not on others.
-- The owner asked for one rule: your own list always has its heart.
--
-- ── who may like what, now ──
--
--   public list                 anybody signed in, as before
--   shared with friends         the friends it is shared with, as before
--   your own list               you, whatever it is
--
-- Nobody else gains anything: a list shared with nobody is still read
-- by its owner alone, and the first two lines are word for word what
-- they were.
--
-- ── what was weighed against it ──
--
-- That a count of yourself says nothing. True, and already so: an owner
-- has been able to like their own public list since 20261017090000.
-- Refusing it on the private one alone was the inconsistency.
--
-- The ranking is untouched: `others`, the likes from anyone but the
-- owner, orders the public shelf, and never counted the owner's own.
-- A private list is not ranked at all.
--
-- ── who sees a like made here ──
--
-- Nobody new. On a list shared with nobody the count goes to its owner
-- alone (`collection_like_counts`), and the activity page lists the
-- owner to the owner.

drop policy if exists "readers like lists they can read with others" on public.collection_likes;
drop policy if exists "readers like lists they can read, owners their own" on public.collection_likes;
create policy "readers like lists they can read, owners their own" on public.collection_likes
  for insert with check (
    -- Still yours to cast and nobody else's.
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.collections c
      where c.id = collection_id
        and (
          c.is_public
          or public.shared_with_me(c.id)
          or c.owner_id = (select auth.uid())
        )
    )
  );
