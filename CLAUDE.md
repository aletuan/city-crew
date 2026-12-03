# City Crew — what a session needs in its first five minutes

This file exists because everything below used to be rediscovered, every
time, by reading CI config and grepping `package.json`. The cost was not
the reading: it was the mistakes made before the reading happened — a
coverage floor found by turning CI red, a channel model found by two wrong
diagnoses, a squash-merged branch pushed with a SHA that was guessed.

Everything here is a fact about this repository, not a preference. The
reasoning behind a decision lives beside the code that makes it; this is
only the map.

## The four workspaces

| | what it is |
|---|---|
| `app/` | The product. Expo / React Native, TypeScript. Almost all work happens here. |
| `supabase/` | Migrations, Edge Functions, RLS. |
| `dashboard/` | The data desk: a small web app for curating the catalog. |
| `data/` | Seeds, review scripts, and frozen bootstrap pipelines kept for provenance. |

The 4.2 MB `citycrew-mockup-dark.html` that used to sit at the root is
gone (cc5d64f is the last commit holding it), along with its whole
pipeline: the Sync button, the `sync-mockup` workflow and Edge Function,
`inject-mockup.mjs`, and the ES5 `itinerary-runtime.js` it was built
from. It had not been re-synced since 8 August and was serving three
places from one city, publicly, on every dashboard deploy. The app is
the demo now.

`pitch/` went with it (6b28404): the recorder that drove the mockup, the
Remotion project, the script and the music credits. Nothing in the four
workspaces referenced it and no CI job read it. **If a rendered pitch
video is still published anywhere, the CC BY 4.0 credit for Kevin
MacLeod's "Carefree" and "Life of Riley" is still owed wherever that
video lives** — deleting the credits file does not end the licence.

## Before you push: the gates, in full

CI (`.github/workflows/checks.yml`) runs five jobs. The `app` job is four
of the five gates and the one that fails:

```bash
cd app
npm run typecheck        # tsc --noEmit
npm run lint             # eslint . --max-warnings=0 — no third state
npm test                 # vitest run
npm run test:tz          # the same suite on a clock with daylight saving
npm run coverage         # the same suite again, with floors
```

A string written with `t()` takes its Traditional Chinese from its
Simplified: after adding or editing one, run `npm run hant` in `app/`
and commit what it writes. `scripts/chinese.test.ts` fails until you do,
and a Traditional word to change is changed in `scripts/hant.ts`, never
in the call.

The same English string must carry the same translation everywhere:
`scripts/translations.test.ts` fails on a second Vietnamese, Japanese or
Chinese line for a string already written, unless the string is listed there
as meaning two things, with the reason.

**A function has a ceiling**: 150 lines of code and a complexity of 25
(`app/oversize.js`). The files already over it are listed there, each
at the size it stood at, and lint is red the moment one grows. Bring a
function down and lower its number in the same change; nothing lowers it
for you.

**A glyph has seven sizes**: `ICON` in `app/src/components/ui/glyph.tsx`
(11, 13, 15, 18, 22, 27, 40), each named for the job it does. `Glyph`'s
`size` takes nothing else, so a number between two steps fails
typecheck; the reasoning and the scales it was weighed against are
written there.

Run all five locally before pushing. One validated push beats three
speculative ones, and a red PR costs a cycle of the reviewer's trust.

**The coverage floors are per file, not on average** (`app/vitest.config.ts`):

| scope | floor |
|---|---|
| `src/lib/**/*.ts` | **100** on statements, branches, functions and lines |
| `src/screens/*.tsx` | 99 lines / 99 statements / 91 branches / 92 functions |
| `src/components/*.tsx` | 95 lines / 95 statements / 93 branches / 91 functions |
| `src/lib/*.tsx` (the providers) | 100 lines / 89 branches |
| `src/*.ts`, `src/components/*.ts`, `src/screens/*/*.ts` (the helpers) | 99 lines / 99 statements / 83 branches / 100 functions |
| `supabase/functions/*/*.ts` | 100 lines / 100 statements / 94 branches / 100 functions |

The screens, components, providers, helpers and Edge Functions floors are a
ratchet: when a file's coverage goes up, raise the floor by hand in the
same change. They are the figures the weakest file stood at, so removing
a covered line can drop a file under the floor without any behaviour
changing — that has happened.

**An Edge Function no test loads is invisible to its floor**: v8 reports
only files something imported. `scripts/edgeFunctionTests.test.ts` fails
instead, until the function gets a `*.fn.test.ts` beside the others in
`src/lib` (load it unchanged, as `deleteAccount.fn.test.ts` does) or a
named reason in that file.

The other jobs: `bundle` (`npx expo export`), `dashboard`, `data`, and
`migrations`, which runs `supabase/tests/run.sh` against a throwaway
Postgres.

## How work ships

```
branch → draft PR → CI green → squash merge → EAS Update publishes itself
```

`app-preview.yml` publishes an EAS Update on every merge that touches
`app/`. Nothing else has to be done to deploy a JavaScript change.

A binary is different and deliberate: **Actions → Release app to
TestFlight**, with a `profile` input. `--no-wait`, so a green job means
"EAS accepted the job", never "there is a build in TestFlight". Watch the
build page *and* the Submissions page; they fail separately.

### Two git rules, both learned the hard way

**Merges are squashes, so a branch tip is never an ancestor of `main`.**
After a merge, reset the branch rather than building on it:

```bash
git fetch origin main && git checkout -B <branch> origin/main
```

**Never abbreviate or reconstruct a SHA.** `git rev-parse HEAD` first,
every time, and pass the full 40 characters to `--force-with-lease` and
to any merge that takes an expected head. A guessed SHA produces a 409
that reads like a race and is not one.

## Supabase

Project ref **`amdvitzpogaejzzqroco`** (`citycrew-data`, ap-southeast-1).

**A merge applies a migration only once approved, and the deploys wait
for it.** `apply-migrations.yml` holds in the `supabase-live` environment
for Approve; the Edge Functions deploy and the EAS Update hold until
every migration in the commit is on live, thirty minutes, then red with
nothing deployed. So code and the migration it needs can merge together;
a migration that drops or renames what live code still reads cannot —
add in one pull request, remove in a later one. By hand, never the
Supabase MCP's `apply_migration`: it stamps the wrong version.
**`docs/migrations.md` has all of it; read it before writing, applying
or waiting on one.**

**Edge Functions deploy themselves.**
`.github/workflows/deploy-functions.yml` deploys the functions whose folder
changed on main (all of them for a change under `_shared/`), from the
`SUPABASE_ACCESS_TOKEN` secret, once the commit's migrations are live, and
checks the project afterwards. `find-address` and
`backfill-phones-once` are live and not in the repo; nothing removes them.

## The EAS channel, and what it decides

A channel is stamped into a binary at build time and never changes.
`app/eas.json` maps profile → channel, and `app/src/lib/channel.ts` reads
it back.

| profile | channel | diagnostics |
|---|---|---|
| `development` | `development` | on — but `__DEV__`, so every millisecond it reports is wrong |
| `preview` | `preview` | **on** — a release binary that is allowed to say what it saw |
| `production` | `production` | **off** |

**TestFlight does not decide the channel — the build profile does.** A
TestFlight build made from the `production` profile is a production
build and records nothing.

**`app/src/lib/legal.ts` is binding.** It promises, in a policy a reader
can open: *"The App Store build sends no diagnostics or usage analytics
of any kind."* Anything that turns diagnostics on for a production build
must change that file in the same commit. A test enforces it
(`decktrace.test.ts › is silent on the build the policy says is silent`).

Apple keeps a pre-release train per `version`, and approving a version on
the App Store closes it: bump `version` in `app/app.json` after every
release, or the next submission is refused whatever its build number.

## How this codebase writes

Read a few files before writing one. The convention is unusual and it is
the point:

- **Comments carry the reasoning, not the mechanics.** What the line does
  is visible; why it is that number is not. `SketchingScreen.tsx` is 40%
  comment and none of it restates the code.
- **Numbers are measured, not chosen** — and the measurement goes in the
  comment beside them. A session once spent four rounds tuning a decode
  gap that measurement showed did not exist.
- **Rejected alternatives stay written down**, with what ruled them out.
- **A test that a mutant passes is not a test.** Check new assertions
  against a deliberately broken implementation before trusting them.

## Where the rest is written

| | |
|---|---|
| `docs/architecture.md` | The layers of the app, which may import which, and what in CI turns red when one does. Read it before moving code between `screens/`, `components/` and `lib/`. |
| `docs/migrations.md` | A migration from a merged file to the live project: the approval, what the deploys wait for, the drift check, applying by hand. Read it before writing, applying or waiting on one. |
| `docs/tracing.md` | Measuring on a real device: the three trace tables, a measuring session, and the diagnosis order for an empty table. |
| `docs/store/listing.md` | App Store copy in three languages, and the catalog figures to re-check before each submission. |
| `docs/store/review-notes.md`, `docs/store/app-privacy-labels.md` | What is pasted into App Store Connect: the notes for App Review and the privacy answers. Each changes before the build it describes is submitted. `review-reply-2.1.md` is the record of one answered request. |
| `app/README.md` | Running the app, the three ways onto a phone, and the Google Maps keys. |
| `docs/testing/e2e-simulator.md` | The Maestro suite on the iOS simulator: what it checks, and the environment failures already hit. Setup is `app/.maestro/README.md`; how to write a flow is `app/.maestro/GUIDELINES.md`. |
| `docs/testing/e2e-plan.md` | The Maestro flows not yet written — the person page, Account, friends and comments — case by case, with the selectors checked against main and the decisions still owed. Results of runs go to `e2e-latest.md`; this file is only the plan, kept apart so a new report cannot overwrite it. |
| `docs/tech-eval-app-store.md` | Third-party data, measured and decided: the Google Places cache that outlives what the Maps Platform ToS allows (C1, still open), what Google search and geocoding cost, the credits owed, and why follower counts are not stored (C4). Read it before touching `import-place.ts`. The work it used to list as open is issue #708, where it can be closed. |
| `docs/place-naming.md`, `docs/planner-origin-distance.md`, `docs/threads-handles.md`, `docs/blurb-drafting.md` | One question each, answered specifically. |
| `docs/collection-ranking.md` | Which public collection a reader sees first: the eight criteria, which are filters and which are weights, the measurements behind each, a trial on two real accounts, and what that trial left undecided. The arithmetic is `app/src/lib/listRank.ts`; a number changed there is changed in the document in the same commit. Read it before touching `listRank.ts`, `useListRank` or `mosaicGroups`. |
| `docs/photo-labels.md` | Photo labels by Claude (type, and the cover criteria), stored as a second scorer in `photo_scores`: the label set, how it grows without breaking old rows, the `photo-labels` skill, and the legal open questions. Its steps are ticked in the PR that does each. |
| `docs/photo-critic.md` | Photo scoring as a critic: the purpose, the principles, what Apple Vision does today, what was measured (Vision, and the SigLIP 2 / CLIP trial stopped on 16 Oct, its code removed), the licence limits on training data, and the steps still open. Read it before starting on any of them: a new step begins with a one-page proposal. A PR that does one of its steps marks it there in the same PR. |
| `docs/collection-feed-plan.md` | The plan that makes a collection the thing every social interaction hangs on: the principles (one card a collection or a place, hearts only, strangers see less than friends), the five steps and which need a migration or a change to the privacy policy. A PR that does one of its steps marks it there in the same PR. Read it before touching `ActivityCard` or `screens/person/Shared`. |
| `docs/comments-plan.md` | Comments on a collection: the eleven decisions and what each was weighed against, the data model as it stands (a comment hangs on a *subject*, one foreign-key column per kind, so a check-in is a column and a branch away), and the steps C0–C11, all behind the `comments` flag until a reviewed release. The only copy: the Project's document of the same name is a pointer to it. A PR that does one marks it there in the same PR. Read it before touching anything named `comment`. |
| `docs/checkin-photos-plan.md` | Photos on a check-in, up to three (owner, 24 Nov 2026): why a private bucket written only by an Edge Function, the attacks it is built against (free hosting, storage filling, files posing as JPEG, GPS in EXIF), the caps, moderation, and the steps K0–K6 behind the `checkin_photos` flag. A PR that does one marks it there in the same PR. Read it before touching anything that uploads or shows a check-in photo. |
| `docs/checkin-video.md` | A TikTok link in a check-in's note drawn as a video (issue #1739; owner, 2 Dec 2026): why the note itself holds it (the link rewritten on save to creator and post, no migration), what TikTok does and does not serve (measured: no thumbnail, no title), why a pasted share link is never opened (it names the sharer), and what is owed before the `checkin_video` flag is on. Read it before touching `noteVideo.ts`, `NoteVideo` or `resolve-video`. |
| `docs/profile-home-plan.md` | The last tab opens your own person page and Account becomes a page under it (owner, 19 Nov 2026): the decisions, the rule that every reason for the tab's dot is visible on that page and clears when handled, the navigation traps, and the four pull requests P1–P4. A PR that does one marks it there in the same PR. Read it before touching `ProfileHome`, `AccountProfile`, `PersonScreen` or the tab bar's dots. |
| `docs/profile-create-plan.md` | Check-in and a new collection started from your own person page (owner, 1 Dec 2026): the "Hoạt động" row and its two-part pill, the place picker (five nearest within 300 m, measured; search; a place not yet in the app), a check-in at an unreviewed place seen only by its owner, and the steps N1–N5, all done; the `profile_create` flag they were built behind is gone. A PR that does one marks it there in the same PR. Read it before touching the person page's head row or adding a way to start a check-in. |
| `docs/wall-plan.md` | The cover on a person's page, chosen by its owner from a city, a collection's cover or one upload (owner, 21 Nov 2026): the decisions, the two columns on `profiles`, and the steps W1–W4. A PR that does one marks it there in the same PR. Read it before touching `usePageCover` or the person page's head. |
| `docs/live-checkins-plan.md` | Check-ins pushed live to Explore's shelf (owner, 27 Nov 2026): Realtime Broadcast from database triggers, hearts as a delta the app applies in place and everything else as an empty signal that re-asks `featured_checkins`, what moves at once and what waits for the "new activity" pill, the cost at four sizes, the two thresholds, and the steps L0–L6 behind the `checkin_live` flag. A PR that does one marks it there in the same PR. Read it before adding anything that listens on a Realtime channel. |
| `docs/ai-agent-planner.md` | The planner as an agent: the line between the deterministic planner and the model, the `plan-assist` contract, the taste profile, cost. Read it before touching `lib/planner.ts`, `lib/assist.ts` or `plan-assist`. |
| `docs/signup-highlight-tour.md` | The five steps shown after sign-up and their words. Read it before touching `SignupTour`. |
| `docs/mobile-setup.md` | Turning the data desk on from a phone: what is configured, and the secrets still set by hand. |
| `docs/history/` | Plans and specs for work that already shipped. Provenance, not instructions. |
