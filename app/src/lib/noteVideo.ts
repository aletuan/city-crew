// A video in a check-in's note: a TikTok link the author pasted among
// their words (issue #1739; owner, 2 Dec 2026).
//
// There is no column for it. The note *is* the record: when a note is
// saved, a link is rewritten in place to the one shape this file reads —
//
//     https://www.tiktok.com/@creator/video/7710571301353606408
//
// — and every surface that already carries a note carries the video with
// it. A reader's phone takes the creator and the id out of the text and
// asks nobody. What that bought: no migration, no new read path through
// the six queries that return a note, and nothing to keep in step.
//
// Why the link is rewritten rather than kept as pasted. What TikTok's
// share sheet copies is a short link (`vt.tiktok.com/ZSs…/` in Vietnam,
// `vm.` elsewhere), and it names the person who shared it: opened, the
// page says "… shared a video with you" over their TikTok name, face and
// follower counts (seen on the owner's phone, 2 Dec 2026). The short
// code and the `_r` / `_t` parameters carry that. A check-in that sent
// its readers to the pasted link would show them its author's TikTok
// account, which the author did not choose to publish here. So only the
// creator and the id are ever opened, built again from the parts —
// never the string that was pasted.
//
// A short link cannot be read here: where it leads is known only to
// TikTok. `resolve-video` follows it, on the server, once, when the note
// is saved (`settled`). One it could not follow stays in the note as the
// words it is today — not a video, not pressable.
//
// A video, or a slideshow: `/@creator/photo/{id}` is TikTok's post of
// pictures set to music, shared by the same short links, and its player
// plays one as it plays a video (its page gives every parameter for
// "video, image"). They were words until 6 Dec 2026 — "only video" was
// the first cut, not a reason — when the owner pasted one and nothing
// happened. The note keeps which it is, because that is the post's
// address. Other hosts are other people's pages and stay words. One
// post a note, the first: a note is 280 characters, and a card with two
// players in it is a playlist, not a visit.
//
// Measured before any of this was written (2–3 Dec 2026, the two links
// of the issue; the figures are in #1739):
//   - oEmbed answers a short link with the post's id and the player's
//     URL, and no title, author or thumbnail — on a phone in Vietnam and
//     from an Edge Function in us-east-2 alike;
//   - the video's page, asked from that server, carries no `og:title`,
//     `og:description` or `og:image`.
// So there is no thumbnail to draw from any documented source, and the
// creator's name comes from the URL — which is why a chip, and why the
// handle is kept in the note.
//
// Rejected:
//   - a `checkin_videos` table filled by a trigger: one more thing every
//     read of a note has to join, for two strings the note can hold;
//   - resolving on the reader's phone: a call to TikTok for every card
//     scrolled past, by people who pressed nothing;
//   - reading the page's `__UNIVERSAL_DATA_FOR_REHYDRATION__` script for
//     a title and a picture: an internal format, not a link preview.

// ── one service today, written for more ──
//
// Everything a card or the player needs to know about a service is in
// `SERVICES`: its name as a chip prints it, the page a video has there,
// and the address of the service's own player for it. `NoteVideo.provider`
// is a key of that table, and nothing outside this file spells "tiktok".
// A second service (YouTube was the one discussed, 3 Dec 2026: its oEmbed
// documents a title and a thumbnail) is a row here, a pattern below, and
// its hosts in `resolve-video` if its share links need following — not a
// change to the chip, the mark or the sheet that plays it.
//
// The player's address is TikTok's embed player, documented at
// developers.tiktok.com/docs/en/embed-player: `/player/v1/{post id}`,
// 325×578 at the least. `autoplay` because the press that opened the
// sheet was the reader's press on play; `rel=0` because what follows a
// video there is other people's videos, and the reader asked for one.
/** What a post is at its service: moving pictures, or still ones set to
 *  music. The word is the one in its address. */
export type PostKind = 'video' | 'photo';

const SERVICES = {
  tiktok: {
    name: 'TikTok',
    page: (creator: string, id: string, kind: PostKind) => `https://www.tiktok.com/@${creator}/${kind}/${id}`,
    player: (id: string) => `https://www.tiktok.com/player/v1/${id}?autoplay=1&rel=0`,
    // Where the player's own frame may go without leaving the sheet.
    inside: 'https://www.tiktok.com/player/',
  },
} as const;

export type VideoService = keyof typeof SERVICES;

export type NoteVideo = {
  provider: VideoService;
  /** The creator's handle, without the @. */
  creator: string;
  /** The service's id for the post: digits, too long for a number. */
  id: string;
  /** A video, or a slideshow (`PostKind`). */
  kind: PostKind;
  /** The one address a press opens outside the app: built from the two above. */
  url: string;
};

/** The service's name, as a chip prints it. */
export function serviceName(video: NoteVideo): string {
  return SERVICES[video.provider].name;
}

/** The service's own player for this video: what the sheet loads. */
export function playerUrl(video: NoteVideo): string {
  return SERVICES[video.provider].player(video.id);
}

/**
 * Whether the player's frame may load this address in the sheet. The
 * player itself, yes; anything else — a creator's page, a sound, the
 * store — is the service's own site, and a reader who wants it is handed
 * to the service's app, not walked around it inside ours.
 */
export function staysInPlayer(video: NoteVideo, address: string): boolean {
  return address.startsWith(SERVICES[video.provider].inside);
}

// A handle is letters, digits, dots and underscores, 2–24 by TikTok's own
// rule; the bound here is looser so a rule they relax does not turn a
// video back into words. An id is 19 digits today and was 18 not long
// ago.
const CANONICAL = /https?:\/\/(?:www\.|m\.)?tiktok\.com\/@([A-Za-z0-9._]{1,40})\/(video|photo)\/(\d{8,25})(?:[/?#][^\s]*)?/i;
// What the share sheet copies: `vt.` and `vm.` codes, and `/t/` on the
// main host, which the web's own share button gives.
const SHORT = /https?:\/\/(?:(?:vt|vm)\.tiktok\.com\/[A-Za-z0-9]{4,24}|(?:www\.)?tiktok\.com\/t\/[A-Za-z0-9]{4,24})\/?(?:\?[^\s]*)?/i;

/** The address a press opens, from the parts and nothing else. */
export function videoUrl(creator: string, id: string, kind: PostKind = 'video'): string {
  return SERVICES.tiktok.page(creator, id, kind);
}

// The word in an address, as the type has it: the pattern takes either
// case, the address is written in one.
const kindOf = (word: string): PostKind => (word.toLowerCase() === 'photo' ? 'photo' : 'video');

// The note without the link: its line closed up where the link stood
// among words, and gone where the link stood alone — with no wider gap
// left between the lines above and below than a note is written with.
function without(note: string, link: string): string {
  const [before, ...after] = note.split(link);
  const HOLE = '\u0000';
  return `${before}${HOLE}${after.join(link)}`.split('\n')
    .flatMap((line) => {
      if (!line.includes(HOLE)) return [line];
      const rest = line.replace(HOLE, ' ').replace(/ {2,}/g, ' ').trim();
      return rest ? [rest] : [];
    })
    .join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

/**
 * A note as a card draws it: the words, and the video that was among
 * them. No video: the note, untouched, and null.
 */
export function videoIn(note: string | null | undefined): { words: string; video: NoteVideo | null } {
  const said = note ?? '';
  const m = CANONICAL.exec(said);
  if (!m) return { words: said, video: null };
  const [link, creator, word, id] = m;
  const kind = kindOf(word);
  return { words: without(said, link), video: { provider: 'tiktok', creator, id, kind, url: videoUrl(creator, id, kind) } };
}

/**
 * A note as this build draws it: `videoIn` with the `checkin_video` flag
 * on, and the note as written — link and all — with it off.
 */
export function noteParts(note: string | null | undefined, on: boolean): { words: string; video: NoteVideo | null } {
  return on ? videoIn(note) : { words: note ?? '', video: null };
}

/** Whether saving this note has a link to settle first (`settled`). */
export function carriesLink(note: string | null | undefined): boolean {
  const said = note ?? '';
  return CANONICAL.test(said) || SHORT.test(said);
}

/** The first share link in a note that only TikTok can follow, or null. */
export function shortLinkIn(note: string | null | undefined): string | null {
  return SHORT.exec(note ?? '')?.[0] ?? null;
}

/**
 * A note as it is saved: its video link in the one shape `videoIn`
 * reads, and nothing of who shared it.
 *
 * A full link loses its query here, with no call. A short one is handed
 * to `resolve` — the server — and replaced by what it led to; null from
 * there (offline, a deleted post, a profile) leaves the note as it
 * was typed, which is what it would have been before this existed.
 *
 * `max` is the note's bound. A full link is some thirty characters
 * longer than the short one it replaces, so a note written to the last
 * character would no longer fit; that one is left as typed too, rather
 * than cut in the middle of its last word.
 */
export async function settled(
  note: string | null,
  resolve: (link: string) => Promise<string | null>,
  max: number,
): Promise<string | null> {
  if (!note) return note;
  const full = CANONICAL.exec(note);
  if (full) {
    const tidy = note.replace(full[0], videoUrl(full[1], full[3], kindOf(full[2])));
    return tidy.length <= max ? tidy : note;
  }
  const short = shortLinkIn(note);
  if (!short) return note;
  const led = CANONICAL.exec((await resolve(short)) ?? '');
  if (!led) return note;
  const tidy = note.replace(short, videoUrl(led[1], led[3], kindOf(led[2])));
  return tidy.length <= max ? tidy : note;
}
