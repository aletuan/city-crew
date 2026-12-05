// The cover and the title of a video linked from a check-in's note
// (issue #1739; owner, 3 Dec 2026). docs/checkin-video.md has the whole.
//
// TikTok serves us neither: oEmbed answers without a thumbnail or a
// title, and the video's page without an Open Graph image (measured 2–3
// Dec, two videos, from a phone in Vietnam and from here). Microlink, a
// link-preview service, answers with both — for the issue's video a
// 960×540 JPEG of 19.7 KB and a 42-character title, in about seven
// seconds. The picture's address is TikTok's own CDN and is signed to
// expire some 47 hours later, so it is copied here and now: into the
// `video-thumbs` bucket, with a row in `video_previews` that says so.
// A card draws the copy; nothing a reader's phone loads comes from
// TikTok or from Microlink.
//
// Asked by the app after a note is saved, and not waited for: the seven
// seconds are nobody's to sit through. Until the row is there a card
// draws the chip it drew before there were pictures, and it goes on
// drawing it when this fails.
//
// ── what must not be possible ──
//
//   - **Spending the service for a video nobody linked.** The caller
//     must be signed in, and some check-in's note must hold this
//     video's address. Asked in the database, not taken from the
//     request. Until 3 Dec 2026 it had to be a check-in of the caller's
//     own, and a cover was asked for only as its note was saved: a
//     check-in a day older than covers then stayed a chip to everyone,
//     and so would any whose one try had failed (the bot wall, below).
//     Now the reader who finds no cover asks (`askForCover`, in the
//     app). What that opens is bounded by the lines that follow, and
//     the answer tells a caller nothing they could not read on a card.
//   - **Spending it over and over on a video it has no picture of.**
//     A try that came back without a picture is written down
//     (`video_preview_misses`), and for `MISS_REST_MS` afterwards only
//     someone whose own check-in links the video can have it tried
//     again — the author saving their note, as before. Every reader of
//     a place's page would otherwise be three asks each, each time the
//     app opens.
//   - **Spending it twice.** A video that has a row is answered at once
//     and Microlink is not asked.
//   - **Spending it without end.** A day's new previews stop at
//     `DAY_MOST`, whoever asks: the free plan is 25 requests a day with
//     a key (and read `5` without one from this address), and a paid
//     one is a monthly figure.
//   - **Fetching what the service points at, wherever that is.** The
//     picture's address comes back from a third party. It is fetched
//     only over https from TikTok's image hosts (`CDN`), only as an
//     image of three kinds, and only up to the bucket's megabyte — read
//     as it arrives, so a body that lies about its length is dropped at
//     the megabyte and not after.
//   - **Taking a bot wall for the video.** TikTok sometimes answers the
//     service with one, and its "picture" is then somebody's logo. Only
//     a picture on TikTok's own image hosts is one; anything else is
//     asked about again, three times in all, and then given up.
//   - **Sending Microlink anything but the video.** It is asked about
//     `/@creator/video/{id}` built again from the two parts: no share
//     code, no `_r` / `_t`, nothing of who is asking.
//
// `MICROLINK_API_KEY` is optional. Without it the free endpoint is
// asked; with it, the paid one, with the key in a header.
//
// Answers: 200 `{ ok: true, fresh }` when the row is there (new or not);
// 4xx for a caller who may not ask or a link that is not a video; 422
// when the service had no picture; 429 at the day's ceiling, and for a
// reader's ask about a video that was tried lately; 502 when
// the service, the CDN or our own storage failed. The app reads none of
// them: it asks the table.

import { createClient } from "npm:@supabase/supabase-js@2";
import { http } from "../_shared/http.ts";

const { CORS, json } = http();

// A video, or a slideshow (`/photo/`, 6 Dec 2026): the post's own word
// is kept, in the page asked about and in the note looked for.
const VIDEO = /^\/@([A-Za-z0-9._]{1,40})\/(video|photo)\/(\d{8,25})\/?$/;
const PAGE_HOSTS = new Set(["www.tiktok.com", "tiktok.com", "m.tiktok.com"]);
// TikTok's image hosts, by suffix: the issue's picture came from
// `p16-common-sign.tiktokcdn-us.com`, and the regional ones differ only
// before the suffix.
const CDN = [".tiktokcdn.com", ".tiktokcdn-us.com", ".tiktokcdn-eu.com", ".ibyteimg.com", ".byteimg.com", ".muscdn.com"];
const KINDS: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const MOST_BYTES = 1048576;
const DAY_MOST = 100;
// How many times the service is asked about one video before it is
// taken to have no picture of it (see the loop).
const ASKS = 3;
// Seven seconds measured for the service; three times that before giving up.
const SERVICE_WAIT_MS = 20000;
const IMAGE_WAIT_MS = 8000;
// How long a video that gave no picture is left alone when it is a
// reader who asks. A day: the free plan's allowance is counted by the
// day (25 with a key), a failed video costs up to `ASKS` of it, and the
// one failure seen so far (3 Dec 2026, the bot wall) was gone a minute
// later — which the author's own save still retries at once.
const MISS_REST_MS = 86400000;

/** The service's title is "<the video's> (@creator) on TikTok", or the
 *  page's with "| TikTok" after it. The video's own words, or null. */
function titled(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const own = raw.replace(/\s*\(@[A-Za-z0-9._]+\)\s+on\s+TikTok\s*$/i, "").replace(/\s*\|\s*TikTok\s*$/i, "").trim();
  return own ? own.slice(0, 200) : null;
}

const side = (n: unknown) => (typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= 4096 ? n : null);

/** The body, up to `most` bytes; null for one that runs past it. */
async function upTo(res: Response, most: number): Promise<Uint8Array | null> {
  const reader = res.body?.getReader();
  if (!reader) return null;
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > most) { await reader.cancel(); return null; }
    parts.push(value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const p of parts) { all.set(p, at); at += p.byteLength; }
  return all;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);

  const admin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );
  const token = req.headers.get("Authorization")?.replace("Bearer ", "") ?? "";
  const { data: userData } = await admin.auth.getUser(token);
  const uid = userData?.user?.id;
  if (!uid) return json({ error: "not signed in" }, 401);

  const body = await req.json().catch(() => null) as { url?: unknown } | null;
  let asked: URL | null = null;
  try { asked = typeof body?.url === "string" ? new URL(body.url) : null; } catch (_) { asked = null; }
  const video = asked && asked.protocol === "https:" && PAGE_HOSTS.has(asked.hostname) ? VIDEO.exec(asked.pathname) : null;
  if (!video) return json({ error: "not a video" }, 400);
  const [, creator, post, id] = video;
  const page = `https://www.tiktok.com/@${creator}/${post}/${id}`;

  const { data: have } = await admin.from("video_previews").select("video_id").eq("provider", "tiktok").eq("video_id", id).maybeSingle();
  if (have) return json({ ok: true, fresh: false });

  // Somebody linked it: a check-in with this address in its note — the
  // caller's own, or failing that anybody's. A handle may hold `_`,
  // which a pattern reads as "any one character"; escaped, so `a_b`
  // does not also match `axb`.
  const noted = `%/@${creator.replace(/[%_\\]/g, "\\$&")}/${post}/${id}%`;
  const { data: own } = await admin.from("checkins").select("id").eq("user_id", uid).ilike("note", noted).limit(1);
  if (!own?.length) {
    const { data: any } = await admin.from("checkins").select("id").ilike("note", noted).limit(1);
    if (!any?.length) return json({ error: "no check-in links this video" }, 403);
    // A reader's ask, then: not for a video that gave no picture lately.
    const { data: miss } = await admin.from("video_preview_misses").select("last_at")
      .eq("provider", "tiktok").eq("video_id", id).gte("last_at", new Date(Date.now() - MISS_REST_MS).toISOString()).maybeSingle();
    if (miss) return json({ error: "tried lately, and there was no picture" }, 429);
  }

  /** The answer for a try that spent the service and got no picture:
   *  written down first, so readers leave the video alone for a while.
   *  A note that could not be written changes nothing in the answer. */
  const missed = async (error: string, status: number) => {
    await admin.from("video_preview_misses").upsert({ provider: "tiktok", video_id: id, last_at: new Date().toISOString() });
    return json({ error }, status);
  };

  const dayAgo = new Date(Date.now() - 86400000).toISOString();
  const { count } = await admin.from("video_previews").select("video_id", { count: "exact", head: true }).gte("created_at", dayAgo);
  if ((count ?? 0) >= DAY_MOST) return json({ error: "enough previews for one day" }, 429);

  // Asked up to three times. TikTok answers some of the service's
  // fetches with its bot wall, and what comes back then is that page's
  // metadata: for one video on 3 Dec 2026 the "image" was a 123×50 SVG
  // on www.akamai.com, and the same question asked again a minute later
  // gave the video's own cover. So an answer whose picture is not on
  // TikTok's image hosts is not taken as "no picture": it is asked again
  // with `force`, which makes the service fetch afresh and not hand back
  // what it has. A service that fails outright is not asked again — that
  // is its answer, and each ask is one off the day's allowance.
  const key = Deno.env.get("MICROLINK_API_KEY") ?? "";
  let found: { title?: unknown; image?: { url?: unknown; width?: unknown; height?: unknown } | null } | null = null;
  let from: URL | null = null;
  for (let ask = 0; ask < ASKS && !from; ask++) {
    try {
      const res = await fetch(`https://${key ? "pro" : "api"}.microlink.io/?url=${encodeURIComponent(page)}${ask ? "&force=true" : ""}`, {
        headers: key ? { "x-api-key": key } : {},
        signal: AbortSignal.timeout(SERVICE_WAIT_MS),
      });
      const said = await res.json() as { status?: unknown; data?: typeof found };
      found = res.ok && said.status === "success" ? said.data ?? null : null;
    } catch (_) {
      return missed("the preview service did not answer", 502);
    }
    if (!found) return missed("the preview service refused", 502);
    let at: URL | null = null;
    try { at = typeof found.image?.url === "string" ? new URL(found.image.url) : null; } catch (_) { at = null; }
    from = at && at.protocol === "https:" && CDN.some((suffix) => at!.hostname.endsWith(suffix)) ? at : null;
  }
  if (!found || !from) return missed("no picture for this video", 422);

  let bytes: Uint8Array | null = null;
  let kind = "";
  try {
    const res = await fetch(from, { redirect: "error", signal: AbortSignal.timeout(IMAGE_WAIT_MS) });
    kind = (res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    if (!res.ok || !KINDS[kind]) { await res.body?.cancel(); return missed("not a picture", 422); }
    bytes = await upTo(res, MOST_BYTES);
  } catch (_) {
    return missed("the picture did not arrive", 502);
  }
  if (!bytes?.byteLength) return missed("not a picture", 422);

  const path = `tiktok/${id}.${KINDS[kind]}`;
  const { error: stored } = await admin.storage.from("video-thumbs").upload(path, bytes, {
    contentType: kind, upsert: true, cacheControl: "31536000",
  });
  if (stored) return json({ error: "could not store the picture" }, 502);

  const { error: written } = await admin.from("video_previews").insert({
    provider: "tiktok", video_id: id, title: titled(found.title), path,
    width: side(found.image?.width), height: side(found.image?.height), bytes: bytes.byteLength,
  });
  // 23505: another request for the same video wrote its row between the
  // look above and here. The row is there, which is what was asked.
  if (written && written.code !== "23505") return json({ error: "could not record the picture" }, 502);
  return json({ ok: true, fresh: !written });
});
