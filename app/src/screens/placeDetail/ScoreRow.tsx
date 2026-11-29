// What the page's sheet opens on: Check in, the page's one button, and
// Directions beside it; over them the price, when the price is shown.
//
// The rating stood at the head of this line until 29 Nov 2026 — a star,
// the score, "3.6k on Google" — with Check in as a pill at its right
// end. The rating is on the photograph now, under the place's name
// (`Hero`), so what is left here is what there is to do.
//
// ── the two buttons ──
//
// Check in filled, taking the row; Directions a disc at its end, the
// arrow the map's own button wears. For a morning Check in had the
// row's whole width, and under a photograph it was the heaviest thing
// on the page (owner, 29 Nov 2026). The pair is the dock's (`Dock`): a
// sentence and a disc, so the head and the dock that replaces it when
// it scrolls away are one thing in two places. The bookmark is not a
// third: it is on the photograph, where a card has it.
//
// Directions is drawn only beside Check in. Alone it would be a disc at
// the head of a page with nothing to stand next to, and its own row,
// with the map, is further down (`InfoCard`).
//
// Out of PlaceDetailScreen since 24 Nov 2026, to bring the screen under
// the ceiling. The two switches that decide whether its parts are drawn
// at all, `place_price` and `place_checkin`, are read here, where they
// are used; nothing else on the page asked.
import { View } from 'react-native';
import PricePill from '../../components/PricePill';
import { Glyph, ICON } from '../../components/ui/glyph';
import { isFree, type Place } from '../../lib/data';
import { useI18n } from '../../lib/i18n';
import { useFlag } from '../../lib/useFlag';
import { colors } from '../../theme';
import { PressableScale } from '../../components/ui';
import { CheckinPill, type CheckinControl } from './CheckinPill';
import { usePlaceRoute } from './route';
import { s } from './styles';

/** Nothing when neither switch draws its part. */
export function ScoreRow({ place, name, cover, cityId, askToSignIn, onCheckin }: {
  place: Place;
  name: string;
  cover: string | null;
  cityId: string | null;
  askToSignIn: (why: 'checkin') => void;
  /** The check-in button, lent to the dock — see `CheckinPill`. Never
   *  called while the switch keeps the button off the page. */
  onCheckin?: (control: CheckinControl | null) => void;
}) {
  const showPrice = useFlag('place_price');
  const { t } = useI18n();
  const toRoute = usePlaceRoute(place);
  const showCheckin = useFlag('place_checkin');
  const priceShown = showPrice && (place.price_display || place.price_vnd != null);
  if (!(showCheckin || priceShown)) return null;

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
      {showCheckin && (
        <View style={s.headActions}>
          <CheckinPill
            place={place} name={name} cover={cover}
            cityId={cityId} askToSignIn={askToSignIn}
            wide onControl={onCheckin}
          />
          {toRoute ? (
            <PressableScale
              onPress={toRoute}
              accessibilityRole="button"
              accessibilityLabel={t('Directions', 'Chỉ đường', '経路', '路线', '路線')}
              contentStyle={s.headGo}
              testID="detail-head-directions"
            >
              <Glyph name="navigate" size={ICON.action} color={colors.accent} />
            </PressableScale>
          ) : null}
        </View>
      )}
    </View>
  );
}
