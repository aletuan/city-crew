// Your face on your own page, in the level's ring, with its pill under
// it and the sheet the pill opens — `profile/HeroFace`.
//
// ── why here (owner, 19 Nov 2026) ──
//
// The ring stood round your picture on the Account page. Account is a
// page under your own page now (docs/profile-home-plan.md), and a new
// badge is a reason for the last tab's dot: the plan's rule puts every
// such reason in sight where the tab opens. The ring's pill wears the
// badge's dot, and the sheet it opens is where the badge is seen.
//
// Yours alone. The level is made of how many places you keep, which is
// a measure of what you do; a visitor sees your face as everyone's is
// drawn. That stays until there is a reason to show it.
//
// The picture stays where every face on this page stands, and the ring
// spreads out from it (`RING_OUT_ON_PHOTO`): into the cover above and the page's
// margin to the left, which the card's padding leaves room for.

import { useMemo } from 'react';
import { View } from 'react-native';
import AvatarPicker from '../../components/AvatarPicker';
import { RING_OUT_ON_PHOTO } from '../../components/EngagementRing';
import { useProfile } from '../../lib/auth';
import { savedPlaces } from '../../lib/badges';
import type { FriendProfile } from '../../lib/data';
import { normalizeHandle } from '../../lib/handle';
import { useMyLists } from '../../lib/save';
import { HeroFace } from '../profile/HeroFace';

// ── pressed, it changes your picture (owner, 19 Nov 2026) ──
//
// As your picture on the Account page does: the same picker (`AvatarPicker`),
// the same sheet of animals, library and camera, without its camera badge
// — the level's pill is under the picture, and Edit profile still wears
// the badge. One picker, so one way to do it from both pages.
//
// And one picture. The picker reads and writes your own profile
// (`lib/auth`), which the Account page draws too, so a picture changed on
// either page is on the other at once. The rest of your page draws you
// from its own fetch of your profile, by handle (`useProfileByHandle`),
// which would still hold the old picture — on the head of every card of
// your feed — until the page was read again. `useOwnPicture` lays your
// own profile's picture over that fetch, as `Bio` lays your bio.

export function OwnFace({ size }: { size: number }) {
  const mine = useMyLists();
  // Distinct places, as the Account page counted them: `savedPlaces`.
  const saved = useMemo(() => savedPlaces(mine.data), [mine.data]);
  return (
    // On the cover's photograph since 28 Nov 2026, so in the ring's
    // dress for one (`EngagementRing`, `onPhoto`).
    <View style={{ margin: -RING_OUT_ON_PHOTO }} testID="person-own-face">
      <HeroFace saved={saved} size={size} onPhoto><AvatarPicker size={size} showCamera={false} /></HeroFace>
    </View>
  );
}

/**
 * The page's person, with your own profile's picture on it when the page
 * is yours — see above. Your profile is read once it has a handle: before
 * that it is the empty one auth starts with, whose picture is "none".
 */
export function useOwnPicture(person: FriendProfile | null, me: string | null): FriendProfile | null {
  const { profile } = useProfile();
  const own = !!person && !!me && person.id === me && !!profile?.handle;
  const url = own ? profile.avatar_url ?? '' : null;
  return useMemo(
    () => (person && url !== null && url !== person.avatar_url ? { ...person, avatar_url: url } : person),
    [person, url],
  );
}

/**
 * Your own page, from the profile the app already holds (owner's
 * recording, 2 Dec 2026).
 *
 * The last tab opens your page by your handle, which it reads off that
 * profile — and the page then asked the database for the same row by
 * that handle and drew a grey head until it answered: 0.25s to 1.75s on
 * the recording (Expo Go, so longer than a release), longest as the app
 * opened and the catalog was being read beside it. Everything the head
 * draws is on the profile in hand: the name, the handle, the picture,
 * the bio and the cover's choice; your id is the session's.
 *
 * So while the page's own read has nothing yet, your page is that
 * profile. The read still goes out, and its answer takes over when it
 * lands — it is the one a pull refreshes, and the one that follows a
 * cover just changed (`useWall`'s `reload`). `handle` is the page's, as
 * normalised: only the page that is yours is filled this way.
 *
 * It also stands where the read comes back empty or failed for your own
 * handle. "Nobody here" over your own tab was never a true thing to say.
 */
export function useOwnPage(asked: FriendProfile | null, me: string | null, handle: string): FriendProfile | null {
  const { profile } = useProfile();
  const mine = !asked && !!me && !!handle && normalizeHandle(profile.handle) === handle;
  const { full_name, avatar_url, bio, wall_kind, wall_ref } = profile;
  return useMemo(
    () => (mine
      ? { id: me as string, handle, full_name, avatar_url, bio, wall_kind, wall_ref }
      : asked),
    [mine, asked, me, handle, full_name, avatar_url, bio, wall_kind, wall_ref],
  );
}
