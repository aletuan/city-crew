# A video in a check-in's note

Issue #1739 has the discussion and the drawings. This is what was decided,
what was measured, and what is built.

## The model (owner, 2 Dec 2026)

Video comes into the app one way: **a TikTok link a person pastes into the
note of their own check-in**, anywhere among the words. There is no upload,
no video attached to a place by the desk, and no entry point for it on a
place's page beyond the check-in that carries it (the desk adds one by
writing a check-in, as `check-in-review` does). Comments on a collection
(`docs/comments-plan.md`) are another thing and not part of this.

## What was measured (2–3 Dec 2026)

The two links of the issue — `https://vt.tiktok.com/ZSsCtFJTa/` and what it
leads to — asked from the owner's phone in Vietnam and from an Edge Function
on the live project (it ran in `us-east-2`).

| asked | answered |
|---|---|
| the short link, redirects followed | lands on `/@creator/video/{id}` in ~0.7 s, with `_r` and `_t` in the query |
| oEmbed, for the short link and for the full one | the post's id and an iframe on `tiktok.com/player/v1/{id}` (325×578); **no** `title`, `author_name` or `thumbnail_url` |
| the video's page, from the server | ~409 KB, **no** `og:title`, `og:description` or `og:image` |
| the short link, opened in a browser | the video, under a banner naming the TikTok account of **whoever shared it** |

Two things follow, and both are built in.

**No thumbnail.** The owner chose a thumbnail row first; nothing documented
serves an image or a title. The page keeps its data in a script block
(`__UNIVERSAL_DATA_FOR_REHYDRATION__`); reading that is scraping an internal
format, and was not done. What is drawn is a chip — a play disc, "TikTok",
the creator — and the creator comes from the URL.

**A pasted link is never opened.** The short code and the `_r` / `_t`
parameters identify the sharer. A reader is only ever sent to
`https://www.tiktok.com/@creator/video/{id}`, built from those two parts.

## How it is kept

In the note, and nowhere else. On save, a link is rewritten in place to
`https://www.tiktok.com/@creator/video/{id}`; a short link is followed first
by the `resolve-video` Edge Function (TikTok's hosts only, three hops, no
body read, signed-in callers). Every read that already returns a note
returns the video with it; a phone takes the creator and the id out of the
text (`app/src/lib/noteVideo.ts`) and asks nobody. No migration.

A link that could not be followed — offline, a deleted video, a slideshow —
stays in the note as words, as every link was before.

## What is built, behind `checkin_video`

- The chip under the words on a place's page ("Khách nói gì") and on a
  person's page.
- A one-line mark, not a press, on Explore's shelf and in the list of your
  own visits, sharing the note's two lines with the words.
- The rewrite on save, in the check-in's sheet.
- **Playing in the app** (3 Dec 2026): a press on the chip opens
  `VideoSheet` — the whole screen, TikTok's embed player
  (`tiktok.com/player/v1/{id}`) in a WebView, the creator across the top and
  "Open in TikTok" under it. Nothing is loaded from TikTok before that press.
  The top frame is held to the player's address; the WebView keeps no cookies.

### The binary

`react-native-webview` is a native module, so the sheet exists only on a
binary built after 3 Dec 2026. The JavaScript reaches older binaries by EAS
Update all the same: there `lib/webview.ts` answers null and the chip opens
the video outside the app, as it did before. `expo-video` was added to the
same binary and is used by nothing yet — it is there so that a video of the
app's own (below) can ship its player by update, not by another build.

### Any service, not TikTok

`lib/noteVideo.ts` › `SERVICES` holds what a service is: its name, a video's
page, its player's address, and where the player's frame may go. The chip,
the mark and the sheet ask that table and spell no service themselves. A
second service is a row there, a pattern for its links, and its hosts in
`resolve-video` if its share links need following.

### A cover and a title (3 Dec 2026)

TikTok serves neither (the table above), so the owner's first choice, a
thumbnail, waited for a source. Microlink is one: its free API, asked about
the issue's video from an Edge Function, answered in about 7 s with a title
(42 characters), a description, and an image — 960×540 JPEG, 19.7 KB, on
TikTok's CDN, its address signed to expire some 47 hours later. (A screenshot
of the player page came back too, 780×1386, 339 KB; not used.) A second video
gave the same from TikTok — nothing — so this is not one video's luck.

What is built on it:

- **`video-preview`** (Edge Function), asked by the app after a note with a
  video is saved, and not waited for. It asks Microlink, fetches the picture
  from TikTok's image hosts only, and copies it into the public bucket
  `video-thumbs` (`tiktok/{id}.jpg`), with a row in `video_previews` (title,
  path, size). Only for a video a check-in of the caller's links; once a
  video; a hundred new ones a day at most.
- **`video_previews`** is keyed by the video, not the check-in: one picture
  however many notes link it, nothing in it about who visited where, and so
  nothing to clean when a note is hidden or an account goes.
- **A card draws the cover** where there is a row (`NoteVideoCard`): the
  picture 16:9 across the card and a play disc — the large form, chosen by
  the owner on 3 Dec over a 128×72 row. No words on it: the title and
  "TikTok · @creator" at its foot were taken off the same day, once seen on a
  phone (the titles were the channel's name over its own handle). A screen
  reader is still told all three, and the creator is named on the sheet the
  video plays in. A card that finds no row draws the chip, and asks once more ten
  seconds later: the cover is made after the note is saved, and its author is
  looking at the card for those seconds.
- **Whoever finds no cover asks for one** (3 Dec 2026, the same evening). A
  cover was first asked for only as its note was saved, by its author. Of the
  three check-ins with a video that day, one — a day older than covers, on a
  place page its author was not looking at — was a chip to everybody, and
  nothing a reader did could change it; a cover whose one try failed would
  have been the same. So `useVideoPreview` asks (`askForCover`) when it finds
  no row: once a video in one opening of the app, signed in only, not waited
  for. `video-preview` makes it when *some* check-in's note links the video,
  not only the caller's. A try that found no picture is written to
  `video_preview_misses`, and for a day after it only the author's own save
  has it tried again: otherwise every reader of a page would be three calls
  of the service each. Rejected: a one-off backfill (it mends today's row and
  not the next failed try), and a schedule that sweeps for missing covers (a
  job and a secret for what a reader's request does as well).
- **The card is told when the server has answered; it keeps no clock**
  (4 Dec 2026). A card that found no cover looked once more ten seconds on,
  from one measurement of seven. The server then took 14.2 s for one video and
  had taken 15.2 s for another (second and third asks of the service after a
  bot wall): the look came back empty and the cover, made four seconds later,
  was not drawn until the page was left and opened again — the owner saved
  the note twice and still saw a chip. Now the ask's answer is the moment
  (`onCoverAnswer`): the author's on saving, a reader's on finding none.
- **While a cover is made, the card holds its frame** (owner, 4 Dec 2026). The
  cover's 16:9 shape, pulsing, with the play disc — it plays as the chip does.
  The wait runs from one second to fifteen, and a chip for all of it said
  nothing was happening. Chosen over a spinner on the chip, which leaves the
  card to jump when the picture lands. Where no cover comes of it the frame
  gives way to the chip. `useVideoPreview` says `making` from the ask going
  out to the row being read.
- **The play mark is one disc of clear glass** (owner, 5 Dec 2026): 44
  across, the picture seen through it under a light blur, a hairline of white
  at a third, a solid 18pt triangle with a soft shadow. It was a 56pt disc of
  45% black with a white rim. Weighed against the triangle alone (sinks into a
  bright picture) and a badge in a corner (too quiet beside photographs in the
  same feed). The first glass had a 30% black veil for contrast and was solid
  charcoal on a phone; the triangle's shadow carries the contrast instead. The
  blur and the veil are tuned from the owner's screenshots, not a drawing —
  the drawing in a browser was what got the first one wrong.
- **The player is embedded, on a page of ours** (5 Dec 2026). Opened as the
  page itself it stopped playing for every video: the sheet's trail showed
  `player/api/v1/items` answering 429 four times and the player giving up with
  2005 TOO_MANY_REQUESTS, on Wi-Fi and 5G, with no referrer. TikTok counts its
  limits "per embedding domain", and in Safari the bare address is not a
  player but "Watch this video on TikTok". The WebView is now given a line of
  HTML at the app's own site (`aletuan.github.io/city-crew/`, nothing fetched
  from it) with the player in an iframe. TikTok is told that site, as by any
  embedder. Whether the 429 goes with it was not known when written: the
  trail under a video that will not play says (`VideoSheet` › `TRAIL`), and
  the cause is always on the screen there, never sent.
- **A slideshow is a post like a video** (owner, 6 Dec 2026).
  `/@creator/photo/{id}` — pictures set to music — was left as words by the
  first cut ("only video"). The owner pasted one: `resolve-video` answered 422
  and the note kept its share link. TikTok's player takes either (its page
  lists its parameters for "video, image"), so the note keeps the post's own
  address, `/photo/` or `/video/`, and the three places that read it
  (`noteVideo.ts`, `resolve-video`, `video-preview`) take both. The card and
  its play mark are the same. Not seen on a phone when written: that the
  player plays one in the sheet, and that the preview service has a picture.
- **A link that leads to no post stays in the note as typed** (owner, 6 Dec
  2026). A profile, a sound, a live: still 422, still words. Offered and
  turned down: refusing to save such a link. It is the author's own line, and
  a note that silently lost part of what was typed is worse than a link that
  is only words.
- **No cover of the place under a video** (owner, 3 Dec 2026): on a person's
  page, a visit that links a video and has no photographs of its own wears no
  picture of the place — the video is its picture, cover or chip. The place's
  cover is for a visit with neither. A visit's own photographs stay, video or
  not. Explore's shelf is unchanged: its card *is* a picture.

`MICROLINK_API_KEY` (a function secret) is optional: without it the free
endpoint is asked — the rate-limit header read `5` from our address — and with
it, the paid one. Rejected for the picture: reading TikTok's hydration script;
a WebView snapshot on the author's phone (a native module more, and no
certainty a video frame can be captured); the check-in's own photograph behind
a play mark (not a frame of the video, captioned as if it were).

Not looked at by the session that built it: the picture itself. Its tools
do not fetch TikTok, and the measurement reported shapes only.

## Owed

1. **The sheet seen on a phone**, on the first build with the WebView: that
   TikTok's player plays in a WebView in Vietnam, with sound, and that
   `incognito` does not stop it. Nothing here could check that.
2. TikTok's developer terms read for an embed inside a native app. The
   player's own page states no restriction on where it is embedded, only a
   per-domain usage limit.

## Later

- **YouTube** (and Shorts): the next service. Its oEmbed documents a title
  and a thumbnail, so the thumbnail row the owner first chose may be possible
  there. Not measured.
- **A video of the app's own**, uploaded by the person who filmed it
  (Cloudflare Stream was weighed against R2, 3 Dec 2026: $5 per 1,000 minutes
  stored and $1 per 1,000 delivered, with transcoding, against a bucket that
  serves the file as uploaded). A project of its own — upload, compression,
  moderation under Guideline 1.2 — with a plan of its own first. It would sit
  beside linked videos, not replace them.
- **Never**: fetching a TikTok video and hosting the copy. A linked video is
  mostly somebody else's; embedding leaves it with its creator.
- **A "Video" pill on a place's cover**, for a video in the desk's own
  check-in only, if videos prove hard to find.
