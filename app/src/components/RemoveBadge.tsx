// The small dark ✕ at a tile's corner, while what the tile is in is being
// arranged: a place in a collection (`collectionDetail/cells`), a photo
// in a check-in (`placeDetail/ReviewPhotos`). Owner, 14 Dec 2026.
//
// Top-left, and a little out past the corner, as the home screen's is:
// the gesture is that screen's — hold an icon, the icons grow their
// badges — and a card's bookmark holds the top right. Near-black with a
// ring of the page's ground, so it reads the same on a pale photograph
// and a dark one and is cut clear of both. Weighed and left: the accent
// (it is the heart's and the save's — a thing kept, not a thing let go)
// and red (in a collection nothing is deleted, and one badge is drawn
// for both).
//
// What a press does is the caller's: a place goes at once with an
// "Undo", a photo is asked about first, because only one of them is
// lost for good.

import React from 'react';
import { StyleSheet } from 'react-native';
import { useScheme } from '../lib/theme';
import { bgHex, onPhoto } from '../theme';
import { PressableScale } from './ui';
import { Glyph, ICON } from './ui/glyph';

/** How far the ✕ stands out past the corner it sits on. */
const OUT = 7;
/** The disc drawn, and the box that presses: 22 is the home screen's own
 *  badge; 44 is a thumb, which on a 111pt tile is the corner's quarter. */
const DISC = 22;
const HIT = (44 - DISC) / 2;

export default function RemoveBadge({ onPress, label, testID }: {
  onPress: () => void;
  /** What VoiceOver says: the thing by name, and what it is taken from. */
  label: string;
  testID?: string;
}) {
  // The ring is the page's ground as a plain colour picked here: a
  // dynamic one on a border follows the phone, not the app (`bgHex`).
  const ring = bgHex[useScheme().scheme];
  return (
    <PressableScale
      onPress={onPress}
      haptic="light"
      scaleTo={0.85}
      hitSlop={HIT}
      style={s.at}
      contentStyle={[s.disc, { borderColor: ring }]}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}
    >
      <Glyph name="close" size={ICON.tiny} color={onPhoto.text} />
    </PressableScale>
  );
}

const s = StyleSheet.create({
  at: { position: 'absolute', top: -OUT, left: -OUT, zIndex: 2 },
  disc: {
    width: DISC, height: DISC, borderRadius: DISC / 2,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#141310', borderWidth: 2,
  },
});
