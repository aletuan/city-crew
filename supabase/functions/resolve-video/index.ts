// Where a TikTok share link leads: the creator and the post, and nothing
// of who shared it (issue #1739; owner, 2 Dec 2026).
//
// A check-in's note can carry a video link (`app/src/lib/noteVideo.ts`
// has the whole of why). What a person pastes is the short link TikTok's
// share sheet copies — `https://vt.tiktok.com/ZSsCtFJTa/` — and only
// TikTok knows where that leads. The app asks here once, when the note
// is saved, and writes the answer into the note in place of the link:
//
//     { "url": "https://www.tiktok.com/@creator/video/7710571301353606408" }
//
// The redirect's target carries `_r` and `_t` in its query, and they,
// like the short code, name the sharer's TikTok account to whoever opens
// the link. The answer is built again from the handle and the id, so
// neither survives.
//
// What this function must not become is a way to make our server fetch a
// URL of the caller's choosing:
//   - the link asked for must be https on one of TikTok's four hosts;
//   - redirects are followed by hand, three at most, and each hop is
//     held to the same hosts — a short link that led anywhere else is
//     answered as not a video;
//   - no body is read. The `Location` header is all that is wanted, and
//     the 400 KB page behind the last hop is never asked for;
//   - the caller is signed in. The answer is no secret, but an open
//     resolver is a free tool for anybody's script.
//
// Measured from a function on this project, 3 Dec 2026: the short link
// of the issue answered its redirect in about 0.7 s. The five seconds
// below are for a slow day; the app waits no longer than that either,
// and saves the note as typed.
//
// A video or a slideshow (`/@creator/photo/{id}`): both are posts the
// player plays. Slideshows were answered 422 until 6 Dec 2026, when the
// owner pasted one and the note kept its share link (`noteVideo.ts` has
// the rest). Anything else a link leads to — a profile, a sound, a live
// — is still 422, and the link stays the words it was.

import { createClient } from "npm:@supabase/supabase-js@2";
import { http } from "../_shared/http.ts";

const { CORS, json } = http();

const HOSTS = new Set(["vt.tiktok.com", "vm.tiktok.com", "www.tiktok.com", "tiktok.com", "m.tiktok.com"]);
const POST = /^\/@([A-Za-z0-9._]{1,40})\/(video|photo)\/(\d{8,25})\/?$/;
const HOPS = 3;
const WAIT_MS = 5000;

function allowed(link: string): URL | null {
  try {
    const u = new URL(link);
    return u.protocol === "https:" && HOSTS.has(u.hostname) ? u : null;
  } catch (_) {
    return null;
  }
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
  if (!userData?.user?.id) return json({ error: "not signed in" }, 401);

  const body = await req.json().catch(() => null) as { url?: unknown } | null;
  let at = typeof body?.url === "string" ? allowed(body.url) : null;
  if (!at) return json({ error: "not a TikTok link" }, 400);

  for (let hop = 0; hop <= HOPS; hop++) {
    const post = POST.exec(at.pathname);
    if (post) {
      return json({ url: `https://www.tiktok.com/@${post[1]}/${post[2]}/${post[3]}` });
    }
    if (hop === HOPS) break;
    let next: string | null = null;
    try {
      const res = await fetch(at, { method: "GET", redirect: "manual", signal: AbortSignal.timeout(WAIT_MS) });
      next = res.status >= 300 && res.status < 400 ? res.headers.get("location") : null;
      await res.body?.cancel();
    } catch (_) {
      return json({ error: "TikTok did not answer" }, 502);
    }
    const to = next ? allowed(new URL(next, at).toString()) : null;
    if (!to) break;
    at = to;
  }
  return json({ error: "not a post that plays" }, 422);
});
