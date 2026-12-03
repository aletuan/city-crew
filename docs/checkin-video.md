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

## What is built, behind `checkin_video` (off)

- The chip under the words on a place's page ("Khách nói gì") and on a
  person's page; a press opens the video in TikTok, or the browser.
- A one-line mark, not a press, on Explore's shelf and in the list of your
  own visits, sharing the note's two lines with the words.
- The rewrite on save, in the check-in's sheet.

## Owed before the flag is on for everyone

1. A sentence in the policy (`app/src/lib/legal.ts`, and
   `docs/store/app-privacy-labels.md`): a link pasted into a note goes
   through our server to TikTok to be followed. The policy lists every third
   party by name.
2. The chip seen on a phone.
3. The one check-in live with a short link in its note (the issue's
   example) rewritten, or left as words.

## Later

- **Playing in the app**: TikTok's player (`/player/v1/{id}`) in a
  full-screen sheet. Needs `react-native-webview`, so a binary, and TikTok's
  embed terms read for a native app first.
- **A thumbnail**, if a documented source appears.
- **A "Video" pill on a place's cover**, for a video in the desk's own
  check-in only, if videos prove hard to find.
