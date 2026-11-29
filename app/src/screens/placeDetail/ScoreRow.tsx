// What the page's sheet opens on: what there is to do at the place, as
// one pill (`Actions`); over it the price, when the price is shown.
//
// The rating stood at the head of this line until 29 Nov 2026 — a star,
// the score, "3.6k on Google" — with Check in as a pill at its right
// end. The rating is on the photograph now, under the place's name
// (`Hero`), so what is left here is what there is to do.
//
// Out of PlaceDetailScreen since 24 Nov 2026, to bring the screen under
// the ceiling. The two switches that decide whether its parts are drawn
// at all, `place_price` and `place_checkin`, are read here, where they
// are used; nothing else on the page asked.
import type React from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import PricePill from '../../components/PricePill';
import { Glyph, ICON } from '../../components/ui/glyph';
import { isFree, type Place } from '../../lib/data';
import { useFlag } from '../../lib/useFlag';
import { colors } from '../../theme';
import { CheckinPill, type CheckinControl } from './CheckinPill';
import { PlaceActions } from './Actions';
import { s } from './styles';

/** The price's line, behind its switch, and the pill. */
export function ScoreRow({ place, name, cover, cityId, askToSignIn, onCheckin, onSave, saveAnchor, onPillLayout }: {
  place: Place;
  name: string;
  cover: string | null;
  cityId: string | null;
  askToSignIn: (why: 'checkin') => void;
  /** The check-in button, lent to the dock — see `CheckinPill`. Never
   *  called while the switch keeps the button off the page. */
  onCheckin?: (control: CheckinControl | null) => void;
  onSave: () => void;
  /** The sign-up tour's anchor, on the pill's Save. */
  saveAnchor?: React.Ref<React.ComponentRef<typeof View>>;
  /** Where the pill stands in this block, for the bar's copy of it. */
  onPillLayout?: (e: LayoutChangeEvent) => void;
}) {
  const showPrice = useFlag('place_price');
  const showCheckin = useFlag('place_checkin');
  const priceShown = showPrice && (place.price_display || place.price_vnd != null);
  return (
    <View testID="detail-meta">
      {/* FREE is already a pill of its own, accented because it is
          the one price that is a state; a paid price is quiet text
          and takes a tag glyph.

          Behind its switch because it pushed a three-category row onto
          a second line when it sat among them. This screen is the only
          place in the app that has ever drawn a price, so the switch
          hides it everywhere, on 557 published places of 648. That is
          why it is a row in `app_flags` rather than a deletion — see
          `lib/flags` for the one line that brings it back on every
          phone at once. */}
      {priceShown ? (
        <View style={s.metaRow}>
          {isFree(place) ? (
            <PricePill place={place} />
          ) : (
            <View style={s.priceLine}>
              <Glyph name="pricetag-outline" size={ICON.text} color={colors.textSecondary} />
              <PricePill place={place} />
            </View>
          )}
        </View>
      ) : null}
      {/* Always: a place can be saved whatever the switches say, so
          there is always a pill, and Check in is its first part only
          while `place_checkin` is on. */}
      <View onLayout={onPillLayout} style={priceShown ? s.underPrice : undefined}>
        <PlaceActions
          place={place}
          onSave={onSave}
          saveAnchor={saveAnchor}
          checkin={showCheckin ? (
            <CheckinPill
              place={place} name={name} cover={cover}
              cityId={cityId} askToSignIn={askToSignIn}
              onControl={onCheckin}
            />
          ) : undefined}
        />
      </View>
    </View>
  );
}
