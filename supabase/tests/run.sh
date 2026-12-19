#!/usr/bin/env bash
# Run the migration against a throwaway Postgres and assert what it did.
#
# Not a Supabase stack — no GoTrue, no PostgREST, no JWT. `_harness.sql`
# stubs the two pieces of auth the migrations actually touch. That is
# enough to test the SQL we wrote, which is the part we can get wrong,
# and honest about not testing the part we did not.
#
#   supabase/tests/run.sh
#
# Needs a local postgres (any 14+) on PATH via pg_ctl/initdb.
# Set PG_URL to use a server that is already running (CI); leave it unset
# and a throwaway cluster is created and torn down here (a laptop).
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
PGBIN="${PGBIN:-/usr/lib/postgresql/16/bin}"
PGDATA="${PGDATA:-/var/lib/postgresql/citycrew-test}"
PORT="${PORT:-55432}"
DB=citycrew_test

# Runs as whichever user owns the cluster; postgres refuses to start as root.
as_pg() { if [ "$(id -u)" = 0 ]; then su postgres -c "$1"; else bash -c "$1"; fi; }

if [ -n "${PG_URL:-}" ]; then
  psql_() { psql "$PG_URL/$1" -q -v ON_ERROR_STOP=1 "${@:2}"; }
  admin() { psql "$PG_URL/postgres" -q -v ON_ERROR_STOP=1 "$@"; }
else
  psql_() { psql -h /tmp -p "$PORT" -U tester -d "$1" -q -v ON_ERROR_STOP=1 "${@:2}"; }
  admin() { psql -h /tmp -p "$PORT" -U tester -d postgres -q -v ON_ERROR_STOP=1 "$@"; }
fi

if [ -z "${PG_URL:-}" ]; then
echo "→ fresh cluster at $PGDATA"
as_pg "$PGBIN/pg_ctl -D $PGDATA stop -m immediate" >/dev/null 2>&1 || true
rm -rf "$PGDATA"; mkdir -p "$PGDATA"
[ "$(id -u)" = 0 ] && chown postgres:postgres "$PGDATA"
as_pg "$PGBIN/initdb -D $PGDATA -U tester --auth=trust" >/dev/null
as_pg "$PGBIN/pg_ctl -D $PGDATA -o '-k /tmp -p $PORT -h \"\"' -l $PGDATA/log start" >/dev/null
trap 'as_pg "$PGBIN/pg_ctl -D $PGDATA stop -m immediate" >/dev/null 2>&1 || true' EXIT

for _ in $(seq 1 20); do
  psql -h /tmp -p "$PORT" -U tester -d postgres -c 'select 1' >/dev/null 2>&1 && break
  sleep 0.5
done
fi

# `ASK_ONCE_EVERY_STEP=1` is the second pass, which CI also runs:
# the ask-once rewrite is applied after every migration, so every RLS test
# below runs against rewritten policies. If the rewrite changed any rule,
# a test written for that rule fails.
ASK_ONCE="$(ls "$ROOT"/supabase/migrations/*_rls_ask_once.sql)"
run() {
  psql_ "$@"
  if [ -n "${ASK_ONCE_EVERY_STEP:-}" ] && [[ "$*" == *"/supabase/migrations/"* ]]; then
    psql_ "$1" -f "$ASK_ONCE" >/dev/null
  fi
}

admin -c "drop database if exists $DB;" -c "create database $DB;"
echo "→ auth stub"
run "$DB" -f "$HERE/_harness.sql"

echo "→ accounts that predate the table"
run "$DB" <<'SQL'
insert into auth.users (id, email, raw_user_meta_data) values
 ('11111111-1111-1111-1111-111111111111','a@x.com','{"full_name":"Tuan Anh Le","location":"Hanoi","bio":"Coffee","interests":"Cafe","avatar_url":"http://x/a.jpg"}'),
 ('22222222-2222-2222-2222-222222222222','b@x.com','{"full_name":"Minh Anh"}'),
 ('33333333-3333-3333-3333-333333333333','c@x.com','{}');
SQL

echo "→ migrations"
for f in "$ROOT"/supabase/migrations/*_profiles.sql; do
  run "$DB" -f "$f" >/dev/null
done

echo "→ checks"
run "$DB" -f "$HERE/profiles_test.sql"

# Publishing needs a collections table to attach policies to, and profiles
# to read a byline from — so it runs after the block above rather than
# beside it.
echo "→ collections stub"
run "$DB" -f "$HERE/_collections.sql"
for f in "$ROOT"/supabase/migrations/*_user_collections.sql \
         "$ROOT"/supabase/migrations/*_publish_collections.sql \
         "$ROOT"/supabase/migrations/*_place_submissions.sql \
         "$ROOT"/supabase/migrations/*_bare_handles.sql; do
  run "$DB" -f "$f" >/dev/null
done

echo "→ publish checks"
run "$DB" -f "$HERE/publish_test.sql"

echo "→ submission checks"
run "$DB" -f "$HERE/submissions_test.sql"

# The policies, exercised rather than read. Everything above asserts a
# policy's text; these three files sit a client that owns nothing at the
# tables and check what it can and cannot do. That needs the read side the
# public gets and the editor's key to everything — `mobile_editor_auth`,
# which the harness now has enough of auth and storage to run — plus the
# member writes and the avatar bucket, so the policies under test are the
# ones production runs and not a subset.
echo "→ rls, exercised"
for f in "$ROOT"/supabase/migrations/*_mobile_editor_auth.sql \
         "$ROOT"/supabase/migrations/*_own_collection_members.sql \
         "$ROOT"/supabase/migrations/*_avatars_bucket.sql \
         "$ROOT"/supabase/migrations/*_avatar_cooldown.sql \
         "$ROOT"/supabase/migrations/*_avatars_two_names.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/profiles_rls_test.sql"
run "$DB" -f "$HERE/collections_rls_test.sql"
run "$DB" -f "$HERE/submissions_rls_test.sql"

# Trips need the accounts, the places stub and the cities stub — all of
# which the blocks above have already put in place.
echo "→ trips"
for f in "$ROOT"/supabase/migrations/*_trips.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/trips_test.sql"

# Preferences and history need the accounts and the places stub. Run after
# trips because both blocks insert into the shared places stub and this one
# clears only its own tables.
echo "→ preferences"
for f in "$ROOT"/supabase/migrations/*_preferences.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/preferences_test.sql"

# Independent of everything above — it needs only the places stub — but it
# runs last because it leaves the table as it found it and the checks
# before it do not expect extra rows.
# Nothing to seed and nothing to leave behind: the table is new and the
# checks read the catalog, not the rows.
echo "→ ops tokens"
for f in "$ROOT"/supabase/migrations/*_ops_tokens.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/ops_tokens_test.sql"

# Same again: a new table, and the checks read the catalog and one seed row.
echo "→ app flags"
for f in "$ROOT"/supabase/migrations/*_app_flags.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/app_flags_test.sql"

echo "→ classification"
for f in "$ROOT"/supabase/migrations/*_needs_classification.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/classification_test.sql"

# The vocabulary constraint, applied to the stub the blocks above have
# been writing into. Runs after classification because that block expects
# the table as it found it, and before channel because from here on every
# seeded row has to clear the constraint — which is itself part of the
# test: a seed that stops parsing is a vocabulary change nobody finished.
echo "→ category vocabulary"
for f in "$ROOT"/supabase/migrations/*_focus_fun_categories.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/categories_test.sql"

# The backfill reads rows that already exist, so its test inserts them
# first and the migration runs *after* — the reverse of every block above,
# and the only order that exercises what the migration actually did.
echo "→ channel"
run "$DB" -f "$HERE/channel_seed.sql"
for f in "$ROOT"/supabase/migrations/*_place_source.sql \
         "$ROOT"/supabase/migrations/*_place_channel.sql \
         "$ROOT"/supabase/migrations/*_desk_scan_actor.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/channel_test.sql"

# And the actor backfill's one guard, driven against the migration itself
# rather than a copy of it: put a second account on the allow-list, run the
# same file again, and check it declined to choose between them.
run "$DB" -f "$HERE/channel_two_editors.sql"
for f in "$ROOT"/supabase/migrations/*_desk_scan_actor.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/channel_guard_test.sql"

# Likes on a public collection, and the shelf order they decide. The
# migration needs `collections` to already exist, which the user-collections
# block above has done by here.
echo "→ collection likes"
# The second file narrowed the insert policy so a curator could not like
# their own list; the third widens it back and moves the curator's vote out
# of the ranking instead. Both are named for what they do rather than for
# the table — so they are listed, not globbed for. Order matters: each
# replaces a policy the one before it made.
for f in "$ROOT"/supabase/migrations/*_collection_likes.sql \
         "$ROOT"/supabase/migrations/*_own_collection_not_likeable.sql \
         "$ROOT"/supabase/migrations/*_self_likes_shown_not_ranked.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/collection_likes_test.sql"

# Trip invitations: a membership table, and the first migration in this
# schema that deliberately widens a read. Needs `trips` from the block
# above and `friendships` for the accepted-friend check its insert policy
# makes — friendships has not been run here before, so it comes with it.
# That is also what pins this block here rather than beside the trips one:
# `friendships` declares `likes_on_mine` over `collection_likes`, so it
# cannot run until the likes block below has made that table.
#
# Its test does something no other file here does: it forces RLS on and
# drives the policies as a role that owns nothing, because static policy
# text cannot show what a client actually gets back.
#
# The fourth file (4 Nov 2026) pins the ends of a request and of an
# invitation; its checks live in the same test file, which is why it is
# applied here and not in a block of its own. Listed, not globbed for.
echo "→ trip invites"
for f in "$ROOT"/supabase/migrations/*_friendships.sql \
         "$ROOT"/supabase/migrations/*_trip_invites.sql \
         "$ROOT"/supabase/migrations/*_trip_invites_leave.sql \
         "$ROOT"/supabase/migrations/*_keep_parties_where_they_were.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/trip_invites_test.sql"

# `updated_at` stamping. Late, because it attaches a trigger to four tables
# and every one of them has to exist by the time it runs — `places` and
# `category_terms` from the stub, `trips` and `preferences` from their own
# migrations above.
echo "→ updated_at"
for f in "$ROOT"/supabase/migrations/*_stamp_updated_at.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/updated_at_test.sql"

# Recording on by default, and a row for every account. After the block
# above rather than inside it, for the same reason the channel block runs
# after its seed: the backfill acts on rows that already exist, and
# `preferences_test.sql` inserts its own preference rows by hand — rows this
# migration would have made first, turning two of that file's checks into
# primary-key collisions.
#
# Its filename says what it does rather than which table it touches, so the
# `*_preferences.sql` glob above does not reach it. Listed, not globbed for
# — the same trap the collection-likes block notes, and the one this block
# was added to fix after CI caught the migration never running at all.
echo "→ history on by default"
for f in "$ROOT"/supabase/migrations/*_history_on_by_default.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/history_default_test.sql"

# The theme column (12 Oct 2026). After the block above for the same
# reason that block runs after `preferences_test.sql`: the test updates
# the rows the backfill made. Listed, not globbed, for the same trap.
echo "→ theme on the account"
for f in "$ROOT"/supabase/migrations/*_preferences_theme.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/preferences_theme_test.sql"

# The grid notice's column (22 Oct 2026), beside the theme and after it
# for the same reason. Listed, not globbed, for the same trap.
echo "→ grid notice on the account"
for f in "$ROOT"/supabase/migrations/*_preferences_grid_notice.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/preferences_grid_notice_test.sql"

# Which themes are popular (12 Oct 2026): the count function, then the
# share function that replaced it the same day. After the column they
# read; the test seeds and removes its own ten accounts.
echo "→ popular themes"
for f in "$ROOT"/supabase/migrations/*_theme_counts.sql \
         "$ROOT"/supabase/migrations/*_popular_themes.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/popular_themes_test.sql"

# Every language beyond EN and VI in one column (13 Oct 2026). The JA
# columns' own migration has never run on this bench — it also touches
# `collections` and `cities`, which the stubs above provide by now — so it
# runs first; then the seed, because the backfill carries over rows that
# already exist; then the column and its mirror. The test leaves the stub
# as it found it.
echo "→ place i18n"
for f in "$ROOT"/supabase/migrations/*_japanese_content_columns.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/place_i18n_seed.sql"
for f in "$ROOT"/supabase/migrations/*_place_i18n.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/place_i18n_test.sql"

# The daily caps. After preferences and the collection blocks, because the
# policies it rewrites count rows in those tables; it seeds and removes
# its own account.
echo "→ daily caps"
for f in "$ROOT"/supabase/migrations/*_daily_caps.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/daily_caps_test.sql"

# The editorial identities. Last of all, because it walks the whole path a
# real sign-up takes — reservations lifted, the trigger building profiles
# from metadata, reservations restored — and every block above expects the
# profile and reservation tables as the first block left them.
echo "→ editorial identities"
for f in "$ROOT"/supabase/migrations/*_editorial_identities.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/editorial_test.sql"

# The desk adopting those same identities' lists. Right after them: the
# function it adds only has anything to move once the editorial rows
# exist, and the test seeds a desk account of its own because a bench has
# none of the real one.
echo "→ editorial collections adopted"
for f in "$ROOT"/supabase/migrations/*_editorial_collections_to_owner.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/editorial_adopt_test.sql"

# The safety layer: blocking, reporting, the desk's moderation actions, and
# the launch traces. None of these migrations had run on this bench before
# — a block could have been refusing nothing, a report readable by the
# person it named, and nothing here would have said so. Last, after the
# editorial block, because every table they reach (profiles, collections,
# likes, friendships) is in place by then, and each file below makes and
# removes its own accounts rather than borrowing the ones above.
#
# Applied in the order production applied them: `named_applause` replaces
# `likes_on_mine`, and `blocks` replaces it again with the block filter,
# along with the friend-request policy — so the later file has to win.
echo "→ safety: blocks, reports, moderation"
# Supabase grants execute on every new function to `anon` and
# `authenticated` through default privileges, and `revoke ... from public`
# does not take that back — which is how a definer function granted only
# to `authenticated` in its migration ended up callable signed out. From
# here on the bench does the same, so a migration that means to close a
# function to `anon` has to say so, as it would on the real project.
run "$DB" -c "alter default privileges in schema public grant execute on functions to anon, authenticated;"
for f in "$ROOT"/supabase/migrations/*_named_applause.sql \
         "$ROOT"/supabase/migrations/*_blocks.sql \
         "$ROOT"/supabase/migrations/*_suggested_friends.sql \
         "$ROOT"/supabase/migrations/*_reports.sql \
         "$ROOT"/supabase/migrations/*_moderation_actions.sql \
         "$ROOT"/supabase/migrations/*_startup_traces.sql \
         "$ROOT"/supabase/migrations/*_report_cap_and_photo_reads.sql \
         "$ROOT"/supabase/migrations/*_block_pair_not_probeable.sql \
         "$ROOT"/supabase/migrations/*_close_signed_in_functions_to_anon.sql \
         "$ROOT"/supabase/migrations/*_moderation_log.sql \
         "$ROOT"/supabase/migrations/*_collection_copies.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/reports_rls_test.sql"
run "$DB" -f "$HERE/blocks_rls_test.sql"
run "$DB" -f "$HERE/likes_moderation_rls_test.sql"
run "$DB" -f "$HERE/moderation_log_test.sql"
run "$DB" -f "$HERE/collection_copies_test.sql"

# The second writer `place_photos` has ever had. Inside this block rather
# than after it, and the reason is the `alter default privileges` line
# above: that is what makes a newly created function callable by `anon`
# on the bench the way Supabase makes it on the project. Run before it
# and this migration's three revokes would be taking back a grant that
# was never made — passing `function_grants_test.sql` by accident and
# proving nothing. Run here and both that file and `search_path_test.sql`
# sweep these functions along with every other.
echo "→ local guides"
for f in "$ROOT"/supabase/migrations/*_local_guide_photos.sql \
         "$ROOT"/supabase/migrations/*_uploaders_read_own_photos.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/local_guide_test.sql"

run "$DB" -f "$HERE/function_grants_test.sql"

# The two social handles, and then search paths. The handle migrations are
# applied here rather than above because nothing earlier needs them — each
# only adds a column and a trigger to the stub's `places` — and applying
# them here puts both triggers in front of `search_path_test.sql`, which is
# the check that matters for a function with no `set search_path` of its own.
echo "→ social handles"
for f in "$ROOT"/supabase/migrations/*_place_threads_handle.sql \
         "$ROOT"/supabase/migrations/*_place_instagram_handle.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/instagram_handle_test.sql"

# Which picture stands for a place once a reader has added one. Before the
# search-path sweep on purpose: that block asserts every function in the
# schema pins its own path, and this one is a `security definer` that has
# to be in the database by the time it looks.
echo "→ upload covers"
for f in "$ROOT"/supabase/migrations/*_guide_upload_becomes_cover.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/upload_cover_test.sql"

# The gallery a guide keeps. After the upload-cover block, whose trigger
# the seed here has to undo first, and before the search-path sweep, which
# has to find these definer functions already in the schema.
echo "→ gallery rpcs"
for f in "$ROOT"/supabase/migrations/*_gallery_guide_rpcs.sql "$ROOT"/supabase/migrations/*_gallery_same_rights.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/gallery_rpc_test.sql"

# Per-city grants. Last of the four migrations that touch these policies,
# so it is applied last here too — the order production applies them in,
# and the only order in which the schema under test is the one we ship.
echo "→ local guides, per city"
for f in "$ROOT"/supabase/migrations/*_local_guides_per_city.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/local_guide_city_test.sql"

# The desk's hand on every gallery. After the per-city grants, which
# last redefined `guide_may_manage`, and before the search-path sweep,
# which has to find the function as it now stands.
echo "→ editors keep every gallery"
for f in "$ROOT"/supabase/migrations/*_editors_keep_every_gallery.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/editor_gallery_test.sql"

# Photo scores (15 Oct 2026). Right after the editors' gallery block:
# the write policies ask `guide_may_manage` as that block left it, and the
# test reuses its editor and guides.
echo "→ photo scores"
for f in "$ROOT"/supabase/migrations/*_photo_scores.sql; do
  run "$DB" -f "$f" >/dev/null
done
# Per scorer (16 Oct 2026), applied before either test: the first test
# passing unchanged on the re-keyed table is the proof that phones on
# the older JavaScript, which upsert on `photo_id` alone, still land.
for f in "$ROOT"/supabase/migrations/*_photo_scores_per_scorer.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/photo_scores_test.sql"
run "$DB" -f "$HERE/photo_scores_per_scorer_test.sql"
# The second scorer (17 Oct 2026), after both: they hold the table as it
# was, one row per photograph, and this drops that rule.
for f in "$ROOT"/supabase/migrations/*_photo_scores_second_scorer.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/photo_scores_second_scorer_test.sql"

# Cover reviews (17 Oct 2026): the desk's answer to a suggested cover.
# After the editors' gallery block, whose editor and guide it reuses.
echo "→ cover reviews"
for f in "$ROOT"/supabase/migrations/*_cover_reviews.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/cover_reviews_test.sql"

echo "→ search paths"
for f in "$ROOT"/supabase/migrations/*_pin_trigger_search_path.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/search_path_test.sql"

# One home for public identity. Last, because it redefines the sign-up
# trigger every block above has been creating accounts through, and adds a
# BEFORE UPDATE trigger on `auth.users` that nothing earlier should meet.
echo "→ profile metadata"
for f in "$ROOT"/supabase/migrations/*_profile_metadata_single_source.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/profile_metadata_test.sql"

# The Google refresh: five columns on `places` and the memory that tells
# Google's website and phone from the desk's. Needs only the stub table.
echo "→ google refresh"
for f in "$ROOT"/supabase/migrations/*_google_refresh.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/google_refresh_test.sql"

# Every policy asks who you are once per query. Last, so it rewrites every
# policy the blocks above created; a block added after it must write
# `(select auth.uid())` itself, and the test below fails until it does.
echo "→ rls asks once"
for f in "$ROOT"/supabase/migrations/*_rls_ask_once.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/rls_ask_once_test.sql"

# Ordering your own list. The migration settles ties that already exist,
# so — as for the channel backfill — the rows go in first and the
# migration runs after them.
echo "→ reorder collection"
run "$DB" -f "$HERE/reorder_collection_seed.sql"
for f in "$ROOT"/supabase/migrations/*_reorder_collection.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/reorder_collection_test.sql"
echo "→ guest narration"
for f in "$ROOT"/supabase/migrations/*_guest_narration.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/guest_narration_test.sql"

# Check-ins: a table of the reader's own visits. Needs `places` and the
# auth stub, and the ask-once convention, so after that block.
echo "→ check-ins"
for f in "$ROOT"/supabase/migrations/*_checkins.sql "$ROOT"/supabase/migrations/*_checkins_per_place.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/checkins_test.sql"
# A note and who sees it (24 Nov 2026), on the rows the test above left.
#
# First the table as the live project has it, not as a bare Postgres
# does: Supabase's default privileges give `anon` and `authenticated`
# UPDATE on every table in `public`. Without this line the migration's
# revoke takes back a grant that was never made, and the test's "a visit's
# instant and place are not the owner's to edit" passes on a database
# where they never were — the function grants above were once green the
# same way.
run "$DB" -c "grant update on table public.checkins to anon, authenticated;"
for f in "$ROOT"/supabase/migrations/*_checkin_notes.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/checkin_notes_test.sql"
# Fifty a day across places, by an instant the client cannot write (24 Nov
# 2026). First the table as the live project has it: Supabase's default
# privileges give `anon` and `authenticated` INSERT on every column, and
# without this line the migration's revoke would take back a grant that
# was never made here.
run "$DB" -c "grant insert on table public.checkins to anon, authenticated;"
for f in "$ROOT"/supabase/migrations/*_checkins_per_day.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/checkins_per_day_test.sql"

# The owner's chips on a collection (15 Oct 2026): two columns and their
# checks. Needs only `collections`, which every block above has had.
echo "→ collection kinds"
for f in "$ROOT"/supabase/migrations/*_collection_kinds.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/collection_kinds_test.sql"

# A new profile is dealt one of the bundled animals (20 Oct 2026). Last,
# because from here every blank sign-up gets a face, and the profile
# checks above expect the column as sign-up left it.
echo "→ avatar at sign-up"
for f in "$ROOT"/supabase/migrations/*_preset_avatar_at_signup.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/avatar_preset_test.sql"

# Traditional Chinese (21 Oct 2026): `places.i18n` takes a language and
# its script, `zh-Hant`, and cities gain the hero's three columns.
echo "→ traditional chinese"
for f in "$ROOT"/supabase/migrations/*_zh_hant.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/zh_hant_test.sql"

# A public list stays public around a place that is not live (23 Oct
# 2026): the place goes unseen instead of the list. Last, because it
# removes the triggers `submissions_test` above asserts, and changes the
# rule `blocks_rls_test`'s fixture was written around.
echo "→ lists stay public around places that are not live"
for f in "$ROOT"/supabase/migrations/*_lists_stay_public_around_unlive_places.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/lists_public_around_unlive_test.sql"

# A day's allowance for asking Google (24 Oct 2026): `fetch-place`'s search
# and reverse, counted per account and for everyone. Its own table and a
# definer function, needing nothing above but the roles.
echo "→ fetch-place allowance"
for f in "$ROOT"/supabase/migrations/*_fetch_place_allowance.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/fetch_place_allowance_test.sql"

# Friend suggestions from four sources, and the × (25 Oct 2026): likes,
# copies, shared places and check-ins, each with its reason, and a table of
# the people a reader put away. Reads likes, copies, check-ins, friendships
# and blocks, all in place by now.
echo "→ friend suggestions"
for f in "$ROOT"/supabase/migrations/*_friend_suggestions.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/friend_suggestions_test.sql"

# The review pace (28 Oct 2026): one column on `places` that
# `refresh-places` fills with new Google reviews per 30 days.
echo "→ review pace"
for f in "$ROOT"/supabase/migrations/*_review_pace.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/review_pace_test.sql"

# Ninh Bình's centre (28 Oct 2026): a data fix on one `cities` row that the
# live project added by hand, so the test brings its own rows.
echo "→ ninh binh centre"
run "$DB" -f "$HERE/ninhbinh_centre_test.sql"

# An unchosen theme follows Slate (11 Nov 2026): a data fix on
# `preferences.theme`, 'system' to null. The test seeds its own rows and
# applies the migration itself, after everything that creates the table.
echo "→ unchosen theme follows slate"
run "$DB" -f "$HERE/unchosen_theme_follows_slate_test.sql"

# A list shared with chosen friends (12 Nov 2026): a share table, a read
# policy on lists and their places for the friend named, and triggers that
# end a share with the friendship or a block. Reads friendships, blocks,
# collections and places, all in place by now.
echo "→ collection shares"
for f in "$ROOT"/supabase/migrations/*_collection_shares.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/collection_shares_test.sql"

# Likes kept when a list goes private (13 Nov 2026): the count to the
# owner and to a friend the list is shared with, the names and the copies
# to the owner, and the like button still public-only. Right after the
# shares block, because the count asks `shared_with_me`, which that block
# makes; and after the safety block, whose `likes_on_mine` and
# `copies_of_mine` this replaces. Its filename names what it does, not a
# table, so it is listed rather than caught by an earlier glob.
echo "→ likes kept off public"
for f in "$ROOT"/supabase/migrations/*_likes_kept_off_public.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/likes_kept_off_public_test.sql"

# An activity row carries the actor's id and face (13 Nov 2026): the two
# feeds above, dropped and made again with two more columns each. Right
# after the block that last replaced them, whose test has already read
# them in their old shape; its filename names what it does, so it is
# listed rather than caught by an earlier glob.
echo "→ activity rows carry face"
for f in "$ROOT"/supabase/migrations/*_activity_rows_carry_face.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/activity_rows_carry_face_test.sql"

# A list's statistics (13 Nov 2026): a per-day open counter no client can
# read, the lists a trip started from, and one function that counts all
# four figures for the list's owner — likes and copies with the feeds'
# own exclusions, so it runs after the block that last made those feeds,
# and it reads trips, shares, friendships and blocks, all in place by now.
echo "→ collection stats"
for f in "$ROOT"/supabase/migrations/*_collection_stats.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/collection_stats_test.sql"

# How the public lists were used (14 Nov 2026): one function answering
# three totals per public list to every reader, for the order a shelf is
# shown in. After the statistics block, whose two tables it counts.
echo "→ collection use counts"
for f in "$ROOT"/supabase/migrations/*_collection_use_counts.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/collection_use_counts_test.sql"

# A list's activity for whoever can read the list (15 Nov 2026): who liked
# it, who copied it, and its figures, to a reader as to the owner. After
# the statistics block, whose function it replaces, and the shares, whose
# `shared_with_me` it asks.
echo "→ list activity for readers"
# And the migration after it, the same day: the owner's own like counted
# (`own_like_counted`), which replaces two of its functions in place.
for f in "$ROOT"/supabase/migrations/*_list_activity_for_readers.sql \
         "$ROOT"/supabase/migrations/*_own_like_counted.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/list_activity_for_readers_test.sql"

# What two people have in common (16 Nov 2026): the places both keep in
# public collections, and the public collections both liked, to anybody
# signed in. After the blocks and the likes it reads.
echo "→ in common"
# And the one after it, the same day: places the most lately kept first
# (`in_common_recent_first`), which replaces one of its functions.
for f in "$ROOT"/supabase/migrations/*_in_common.sql \
         "$ROOT"/supabase/migrations/*_in_common_recent_first.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/in_common_test.sql"

# The mark a person wears on their page (16 Nov 2026): editor, guide or
# nothing, to anybody signed in. After the local guides and the blocks it
# reads.
echo "→ role of a person"
for f in "$ROOT"/supabase/migrations/*_role_of.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/role_of_test.sql"

# A list shared with friends can be liked by them and by its owner
# (17 Nov 2026). After the shares and the like counts it reads.
echo "→ likes in the group"
for f in "$ROOT"/supabase/migrations/*_likes_in_the_group.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/likes_in_the_group_test.sql"

# Where the tab bar files what a change of tab took (18 Nov 2026) — the
# third trace table. After the safety block, whose `rls_client` and desk
# account it borrows.
echo "→ tab traces"
for f in "$ROOT"/supabase/migrations/*_tab_traces.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/tab_traces_test.sql"

# Comments on a collection (18 Nov 2026): two tables no client touches
# and the five functions that are the only way in. Last: it reads the
# blocks, the friendships, the editors, the reports and the collections.
echo "→ comments"
for f in "$ROOT"/supabase/migrations/*_comments.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/comments_test.sql"

# A switch on for one account (18 Nov 2026). After the app's switches,
# whose rows it points at, and the safety block's `rls_client`.
echo "→ flag testers"
for f in "$ROOT"/supabase/migrations/*_app_flag_testers.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/app_flag_testers_test.sql"

# Comments, with a delete taking its answers (18 Nov 2026). After the
# comments it rewrites, whose own test ran above against the first rule.
echo "→ comments, cascading"
# A husk and its answer, for the migration to clear — see the seed.
run "$DB" -f "$HERE/comments_cascade_seed.sql" >/dev/null
for f in "$ROOT"/supabase/migrations/*_comments_cascade.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/comments_cascade_test.sql"

# A heart on a comment (18 Nov 2026). After the cascade, whose
# `comment_thread` it remakes with two columns more.
echo "→ comment likes"
for f in "$ROOT"/supabase/migrations/*_comment_likes.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/comment_likes_test.sql"

# Tags made usable (19 Nov 2026): whom a caller may tag, and a place tag
# with its slug. After the likes, whose `comment_thread` it replaces.
echo "→ comment tags"
for f in "$ROOT"/supabase/migrations/*_comment_tags.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/comment_tags_test.sql"

# The owner's side of comments (19 Nov 2026): a closed thread and whose
# list it is, told to the cards and the field. After the tags, whose
# `comment_taggable` it replaces.
echo "→ comment owner"
for f in "$ROOT"/supabase/migrations/*_comment_owner.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/comment_owner_test.sql"

# What happened to you in comments (19 Nov 2026): the Activity screen's
# rows, worked out on read. After the likes and the cascade it reads.
echo "→ comment news"
for f in "$ROOT"/supabase/migrations/*_comment_news.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/comment_news_test.sql"

# A reported comment at the desk (19 Nov 2026, C8): the queue's reading of
# one, and the desk's logged removal. After everything `delete_comment`
# has become, which it calls.
echo "→ comments at the desk"
for f in "$ROOT"/supabase/migrations/*_comment_desk.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/comment_desk_test.sql"

# An account's own comments and hearts, for the copy of its data (19 Nov
# 2026, C9). After the likes and the tags it reads.
echo "→ comment takeout"
for f in "$ROOT"/supabase/migrations/*_comment_takeout.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/comment_takeout_test.sql"

# A visit a friend can see, and a heart on it (24 Nov 2026). Here and not
# beside the other check-in blocks: it asks `friends_with` and
# `blocked_with`, and reads `place_photos` and `cities`, all of which
# exist by now.
echo "→ check-ins for friends"
# The day a visit is told by is the city's own (`cities.tz`); the stub
# table has never needed its clock before.
for f in "$ROOT"/supabase/migrations/*_city_clock.sql "$ROOT"/supabase/migrations/*_checkin_friends.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/checkin_friends_test.sql"

# Photos on a check-in (K1 of docs/checkin-photos-plan.md): the table, the
# private bucket and its read policy, the caps. After the friends' read,
# whose `checkin_seen` and `person_checkins` it builds on, and the storage
# stub the "rls, exercised" block made.
echo "→ check-in photos"
for f in "$ROOT"/supabase/migrations/*_checkin_photos.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/checkin_photos_test.sql"
for f in "$ROOT"/supabase/migrations/*_checkin_photo_orphans.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/checkin_photo_orphans_test.sql"

# A list may be made public from the start (20 Nov 2026). After the daily
# caps, whose insert policy it rewrites with one clause taken out.
echo "→ lists born public"
for f in "$ROOT"/supabase/migrations/*_lists_born_public.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/lists_born_public_test.sql"

# How many people copied each public list (20 Nov 2026), for the figure
# beside the copy button. After the use counts, whose copy half it is.
echo "→ collection copy counts"
for f in "$ROOT"/supabase/migrations/*_collection_copy_counts.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/collection_copy_counts_test.sql"

# Who answered a report (21 Nov 2026): the trigger, then the backfill run
# a second time over the rows the first test file leaves behind. After the
# comment desk, whose removal is the log line the backfill copies from.
echo "→ report handler"
for f in "$ROOT"/supabase/migrations/*_report_handler.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/report_handler_test.sql"
for f in "$ROOT"/supabase/migrations/*_report_handler.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/report_handler_backfill_test.sql"

# The cover a person chooses (W1 of docs/wall-plan.md): the two columns
# and their check, and `moderate_profile`'s fifth argument. Last, because
# it replaces the four-argument function the tests above call by name.
echo "→ profile wall"
for f in "$ROOT"/supabase/migrations/*_profile_wall.sql "$ROOT"/supabase/migrations/*_reports_queue_wall.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/profile_wall_test.sql"


# The desk's search synonyms, tried as a client (22 Nov 2026): the real
# migration's RLS over the stub table, then a reader, a signed-in stranger
# and an editor at it. Last, because once the switch is on every write to
# the table has to clear the editors' policy, and nothing above expects to.
echo "→ category terms, as a client"
for f in "$ROOT"/supabase/migrations/*_category_terms.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/category_terms_rls_test.sql"

# The last two closed tables, tried as a client (22 Nov 2026): desk history
# no client reaches, and reserved handles anyone reads and nobody frees.
# Nothing to apply: both migrations ran in the editorial blocks above.
echo "→ closed tables, as a client"
run "$DB" -f "$HERE/closed_tables_test.sql"

# A check-in photo at the desk (K5 of docs/checkin-photos-plan.md): the
# report, the queue, the desk's hiding and a suspension's. After the
# photos, the comment desk and the wall's queue, whose function and
# policies it makes again.
echo "→ check-in photos at the desk"
for f in "$ROOT"/supabase/migrations/*_checkin_photo_desk.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/checkin_photo_desk_test.sql"

# A public check-in (owner, 25 Nov 2026): the third answer, and the read,
# the heart and the photos' policy that `checkin_seen` decides for all
# three. After the desk, whose report policy already lets anybody who
# sees a photo report it.
echo "→ public check-ins"
for f in "$ROOT"/supabase/migrations/*_checkin_public.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/checkin_public_test.sql"

# A check-in reported whole (owner, 25 Nov 2026): the report, the queue,
# and the desk hiding the note or the whole visit. After public
# check-ins, whose `checkin_seen` and `person_checkins` it makes again.
echo "→ check-ins at the desk"
for f in "$ROOT"/supabase/migrations/*_checkin_report.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/checkin_report_test.sql"

# "Đánh giá từ khách" on a place's page (owner, 26 Nov 2026): the count,
# and the public visits with a note and a photo. After the desk, whose
# hidden visit and hidden note it leaves out.
echo "→ guests on a place's page"
for f in "$ROOT"/supabase/migrations/*_place_guest_reviews.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/place_guest_reviews_test.sql"

# "Hoạt động nổi bật" on Explore (owner, 26 Nov 2026): this week's
# public check-ins with a photo, one city at a time.
echo "→ this week's check-ins on Explore"
for f in "$ROOT"/supabase/migrations/*_explore_highlights.sql "$ROOT"/supabase/migrations/*_highlights_by_place.sql "$ROOT"/supabase/migrations/*_highlights_card_words.sql "$ROOT"/supabase/migrations/*_highlights_per_person.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/explore_highlights_test.sql"

# Words or a photograph, not both (owner, 27 Nov 2026), for the place's
# reviews and the Explore shelf; a card with no photo takes the cover.
echo "→ words or a photograph"
for f in "$ROOT"/supabase/migrations/*_checkin_note_or_photo.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/checkin_note_or_photo_test.sql"

# Who attached a check-in's photo (owner, 28 Nov 2026): the column the
# editor's way through `checkin-photo` records. After public check-ins,
# whose `checkin_photo_readable` it asks.
echo "→ who attached a check-in's photo"
for f in "$ROOT"/supabase/migrations/*_checkin_photo_uploader.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/checkin_photo_uploader_test.sql"

# A check-in at a place the desk has not reviewed (N5 of
# docs/profile-create-plan.md, 1 Dec 2026): its owner's, marked pending,
# and nobody else's. Last, after everything that makes `person_checkins`
# again, and after the shelf and the reviews it asks about.
echo "→ a check-in at an unreviewed place"
for f in "$ROOT"/supabase/migrations/*_checkin_pending_place.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/checkin_pending_place_test.sql"

# The cover of a video linked from a check-in's note (issue #1739, 3 Dec
# 2026): a table everybody reads and only the service role writes, and
# the public bucket its files are in. Stands alone but for the storage
# stub the "rls, exercised" block made.
echo "→ video previews"
for f in "$ROOT"/supabase/migrations/*_video_previews.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/video_previews_test.sql"

# The videos the preview service had no picture for (3 Dec 2026): the
# function's memory, closed to every client.
echo "→ video preview misses"
for f in "$ROOT"/supabase/migrations/*_video_preview_misses.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/video_preview_misses_test.sql"

# An owner likes their own list whatever it is (10 Dec 2026). After the
# likes in the group, whose policy it replaces.
echo "→ an owner likes their own list"
for f in "$ROOT"/supabase/migrations/*_owner_likes_own_list.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/owner_likes_own_list_test.sql"

# A place at a glance, for the map's sheet (10 Dec 2026). After guest
# reviews, whose rule it borrows by asking that function.
echo "→ a place at a glance"
for f in "$ROOT"/supabase/migrations/*_place_glance.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/place_glance_test.sql"

# The order of a check-in's photos, by its owner or the desk (owner, 14
# Dec 2026). After the desk's hiding, whose `hidden_for` it sets.
echo "→ the order of a check-in's photos"
for f in "$ROOT"/supabase/migrations/*_checkin_photo_order.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/checkin_photo_order_test.sql"

# The desk deletes a check-in's photo, and the log says so (owner, 14 Dec
# 2026). After the check-in reports, whose list of actions it extends.
echo "→ the desk's removal of a check-in photo"
for f in "$ROOT"/supabase/migrations/*_checkin_photo_desk_removal.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/checkin_photo_desk_removal_test.sql"

# "Hoạt động nổi bật" reaches back thirty days (owner, 19 Dec 2026).
# After everything that makes `_featured_visits` again.
echo "→ the shelf's thirty days"
for f in "$ROOT"/supabase/migrations/*_highlights_thirty_days.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/highlights_thirty_days_test.sql"

# The shelf reads the city's visits once (19 Dec 2026). The old answers
# are taken first, the migration applied, and the new set against them.
echo "→ the shelf, read once"
run "$DB" -f "$HERE/highlights_read_once_before.sql" >/dev/null
for f in "$ROOT"/supabase/migrations/*_highlights_read_once.sql; do
  run "$DB" -f "$f" >/dev/null
done
run "$DB" -f "$HERE/highlights_read_once_test.sql"
