// Place detail — the photographs as a square to the screen's edges, the
// way back and the bookmark on them in discs of glass; the page risen
// over their foot as a sheet: the name, the place's kinds as the card's
// pills, Check in as the one button; then the highlights, the guests'
// reviews, and one grouped card of Address / Hours / Call / Website rows,
// the weekly table folded behind the open-now line. Once the head has
// scrolled away its actions are in the tab bar's dock (`placeDetail/Dock`).
//
// ── the shape, and the two it was before ──
//
// Until 12 Nov 2026 the hero was full-bleed, up under the clock, with
// back, share and the bookmark floating on it in dark discs and the name
// in 26pt under it.
//
// On 12 Nov the owner sent a mock-up and chose it over that, "simpler": a
// plain bar on the paper — the chevron bare at the left, the name centred
// on one line, the bookmark bare at the right — and the photograph as a
// 5:8 card under the bar. A day earlier the same screen had tried a name
// bar that came in only once the photograph had scrolled away, the
// photograph staying full-bleed with its discs; the owner saw it on the
// phone and called it not pretty.
//
// On 29 Nov the owner went back to the photograph at full width, for a
// reason the mock-up did not weigh: the photograph "bigger and covering
// more", and this page and the place's card saying the same place one
// way. It is not the screen of 11 Nov again — a square where that was
// wide, ending on a sheet as Explore's hero and a person's cover have
// since, the score on the photograph, and the bar a person's cover's own
// (`person/Bar`). What the paper bar had spared the screen comes back
// with it and is that bar's to manage: the discs, the scrim, the light
// ink under the clock. What was measured against bare glyphs on a
// photograph then (41–47% of covers leave a white glyph under 3:1) is
// why they are in discs.

import { useTourAnchor } from '../components/SignupTour';
import { useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Glyph, ICON } from '../components/ui/glyph';
import { shortAddress } from '../lib/address';
import { splitName } from '../lib/name';
import { useCity } from '../lib/city';
import { kindsInOrder } from '../lib/categories';
import { cityTz } from '../lib/clock';
import { useI18n } from '../lib/i18n';
import { localized } from '../lib/localized';
import { useSaveActions } from '../lib/save';
import { colors } from '../theme';
import { AmbientWarmth, Empty, useTabBarClearance } from '../components/ui';
import { KindPills } from '../components/KindPill';
import LocalGuidePanel from '../components/LocalGuidePanel';
import { toPerson, type Nav, type RootRoute } from '../nav';
import { BlurbCard } from './placeDetail/BlurbCard';
import { GuestReviews } from './placeDetail/GuestReviews';
import { InfoCard } from './placeDetail/InfoCard';
import { usePhotoPage, usePlaceLookup } from './placeDetail/usePlacePage';
import { CoverBar, usePastCover } from './person/Bar';
import type { CheckinControl } from './placeDetail/CheckinPill';
import { PlaceDock, usePlaceDock } from './placeDetail/Dock';
import { heroHeight, PlaceHero } from './placeDetail/Hero';
import { PlaceSave } from './placeDetail/PlaceBar';
import { ScoreRow } from './placeDetail/ScoreRow';
import { s } from './placeDetail/styles';

export default function PlaceDetailScreen({ navigation, route }: { navigation: Nav; route: RootRoute<'PlaceDetail'> }) {
  const { t, lang } = useI18n();
  const { city, cities } = useCity();
  const { save, askToSignIn } = useSaveActions();
  const { width, height } = useWindowDimensions();
  // A square to the screen's edges — `placeDetail/Hero`.
  const heroH = heroHeight(width, height);
  // The bar over the photograph, and the page's ground once it has gone:
  // a person's cover's (`person/Bar`), with nobody to wait for.
  const bar = usePastCover(heroH, null, false, true);
  // The page's actions in the tab bar's slot, once the head has gone
  // under the bar; and the head's check-in button, lent to it — `Dock`.
  const dock = usePlaceDock({ heroH, barScroll: bar.onScroll, navigation });
  const [checkin, setCheckin] = useState<CheckinControl | null>(null);
  const { place, loading } = usePlaceLookup(route.params.slug);
  const saveAnchor = useTourAnchor('save', () => { if (place) save(place); }, () => navigation.isFocused());
  const { photoIndex, setPhotoIndex, pageKey, coverUri } = usePhotoPage(place);
  const tabClearance = useTabBarClearance();

  if (loading && !place) {
    return <SafeAreaView style={s.screen}><ActivityIndicator color={colors.accent} style={{ marginTop: 64 }} /></SafeAreaView>;
  }
  if (!place) {
    return <SafeAreaView style={s.screen}><Empty text={t('Place not found.', 'Không tìm thấy địa điểm.', 'スポットが見つかりません。', '找不到该地点。', '找不到該地點。')} /></SafeAreaView>;
  }

  // The pin's category first, so the page leads where the card led.
  const kindOrder = kindsInOrder(place);
  // The card shows the address a local would say — street and ward —
  // not the city, postal code and country Google wrote for a reader
  // anywhere in the world. The share sheet and the Maps link below keep
  // `place.address` whole: both leave the phone. The catalog's names for
  // the current city go along so a city `lib/address` has never heard of
  // is still cut from a short, ward-less address. See `shortAddress`.
  const cityNames = city ? [city.name_vi, city.name_en, city.short_vi, city.short_en] : [];
  const address = shortAddress(place.address, cityNames);
  // The brand as the title; the qualifier Google's listing hung off it —
  // a branch, a tagline — is printed nowhere on this screen. See
  // `lib/name` for the cut.
  //
  // Until 28 Nov 2026 the qualifier was a line under the photograph,
  // filtered by `subtitleBeside` so it never repeated the ward or the
  // address. Measured that day on the 1,606 published places: 345 names
  // carry a spaced dash and 167 of them drew the line — about 124
  // taglines ("Cocktail Bar", "Pizza & Pasta"), 26 areas or branches and
  // 17 buildings. The owner hid it for all of them: the address row a
  // few lines down already says where, and the highlight paragraph says
  // what — the 54 of the 167 that had no paragraph were each given one
  // the same day, so no place lost its only description. Weighed
  // against it: keeping the line for taglines alone (a rule the reader
  // cannot see, and the paragraph says it better), and keeping it for
  // branches alone (the address distinguishes two branches already).
  // The cost, written down: two branches of one brand now differ on
  // this screen by address and photographs only.
  //
  // Hidden, not unbuilt: `subtitleBeside` stays in `lib/name` with its
  // tests, so the line can come back as one call.
  //
  // The district is not printed here either. Until 15 Nov 2026 it was,
  // for a place with no address row — and on that day every one of the
  // catalog's 1,477 places had an address, so the line was drawn for
  // none of them (owner).
  const fullName = localized(place, 'name', lang);
  const name = splitName(fullName);

  return (
    // The photograph runs under the clock; the bar floats over it. The
    // bottom is cleared by `tabClearance`.
    <View style={s.screen}>
      <AmbientWarmth style={{ top: heroH, height: 620 }} />
      <CoverBar
        bar={bar}
        ids="detail"
        title={name.title}
        onBack={() => navigation.goBack()}
        backTestID="detail-back"
        ownGlass
        tools={<PlaceSave slug={route.params.slug} onSave={() => save(place)} saveAnchor={saveAnchor} glass={bar.glass} />}
      />
      <ScrollView
        testID={`detail-place-${place.slug}`}
        contentContainerStyle={{ paddingBottom: tabClearance }}
        showsVerticalScrollIndicator={false}
        onScroll={dock.onScroll}
        scrollEventThrottle={16}
        // For the sheet that follows a check-in, which is drawn in a
        // `Modal` but is this scroll view's descendant in React's tree
        // (`CheckinPill`) — and React Native's touch responders follow
        // that tree, not the screen. A scroll view's default ('never')
        // takes any tap made while the keyboard is up, puts the keyboard
        // away, and drops the tap. So the first press on Done only
        // lowered the keyboard and the sheet sat there until a second
        // (owner's recording, 24 Nov 2026: keyboard down at 0:37.3, Done
        // answering at 0:38.7). 'handled' lets a press that a button
        // takes go to the button. The page has no field of its own, so
        // nothing else here changes.
        keyboardShouldPersistTaps="handled"
      >
        <PlaceHero
          place={place} name={fullName} width={width} height={heroH}
          page={photoIndex} onPage={setPhotoIndex} scrollKey={pageKey}
        />

        <View style={s.body}>
          {/* Measured as one block: the dock waits until all of it,
              the button last, has gone under the bar (`usePlaceDock`). */}
          <View onLayout={dock.onHeadLayout} testID="detail-head">
            {/* ── the head: the name, what it is, the one thing to do ──
                On the page's sheet since 29 Nov 2026, in the order the
                place's card has them under its photograph: the name, then
                what kind of place. The name was the bar's from 12 Nov
                (centred, 20pt, shrunk to fit) while the photograph was a
                card under the bar; the photograph runs under the clock
                now and the bar says the name only once the photograph has
                gone (`CoverBar`). Two lines at most, at 22 (`styles.name`
                has the measurement: 4.7% of names wrap): a name cut to
                one line is a place the reader cannot tell from its
                neighbour.

                The score is not here: it is on the photograph, where the
                card has it (`PlaceHero`). */}
            {/* ── "City Crew pick", the first line under the photograph ──
                Over the name until the name moved into the bar; it stays the
                first thing read on the page, for the reasons below.
                `is_featured` chose Explore's hero and was said nowhere else;
                since 12 Oct 2026 it is said here, and since 14 Oct it is said
                over the name rather than at the right of the Highlights
                heading. "Chosen" is a claim about the place, and the name is
                what the place is called; on the heading row it read as a
                claim about the paragraph, and it was lost on a featured
                place with no paragraph — 6 of the 21 featured places had
                none until 13 Oct, so that was not the empty case the old
                comment took it for. An eyebrow: the kicker above a title is
                where an editor's mark lives on a listing, read before the
                name and gone from the way of everything after it.
                A glyph and the accent on the words, small caps and spaced;
                not a tinted fill, because the accent as a surface is for
                state (`theme.ts`) and a place being featured is not
                something the reader did. The uppercase is a no-op on the
                Japanese, which has no case, so one style serves three.
                Centred from 15 Nov 2026, under a centred name in the bar;
                at the margin since 29 Nov, over a name that starts there. The name's qualifier sat under it until 28 Nov
                2026; see the note at `splitName` above. */}
            {place.is_featured ? (
              <View style={s.pick} testID="detail-pick">
                <Glyph name="ribbon-outline" size={ICON.meta} color={colors.accent} />
                <Text style={s.pickText}>{t('City Crew pick', 'City Crew chọn', 'City Crew のおすすめ', 'City Crew 精选', 'City Crew 精選')}</Text>
              </View>
            ) : null}
            <Text style={s.name} numberOfLines={2} accessibilityRole="header" testID="detail-name">{name.title}</Text>

            {/* ── what the place is ──
                Every category, as the pill the feed's card wears — the card
                says "● Cà phê | +1" because its line has room for one, and
                this is where the "+1" is named (owner, 15 Oct 2026). Same
                component (`KindPill`), so the two cannot drift.

                It replaces the glyphs that sat on the cover since #854. They
                said the same categories a second way — no words, a tap to
                name them — and the reader who came from "+1" did not find
                it there: three of the nine glyphs do not say their kind on
                sight, and the chips under the rating, which were the vibes,
                read as the "+1" instead. The vibes are gone from this
                screen too (the owner's call, the same day): the four
                judgements are on 123 of 976 places, so their absence read
                as a verdict it was not, and the planner, which is what
                they were for, still reads them from the row.

                In `kindsInOrder`: the pin's category first, so the pill that
                leads here is the one the card led with, then the filter
                row's order. 14 under the meta row, the step the vibes kept
                from it. */}
            <KindPills kinds={kindOrder} style={s.kindRow} testID="detail-kinds" />

            {/* The price, when it is shown, and Check in — `ScoreRow`. */}
            <ScoreRow
              place={place} name={fullName} cover={coverUri}
              cityId={place.city_id ?? city?.id ?? null} askToSignIn={askToSignIn}
              onCheckin={setCheckin}
            />
          </View>

          <BlurbCard place={place} />

          {/* The one offer this screen makes to the person who put the
              place here. Draws nothing for everybody else — see
              `LocalGuidePanel`, which asks `canAddPhoto` before it asks
              for anything else.

              Last of the four, and it moved twice to get here. It began
              between the rating and the pills, on the argument that being
              above the pills kept it from interrupting; being above the
              pills *was* the interruption, so it went below them. That
              still left it between the pills and the reason to go, which
              is the same fault one block further down: name, pills and
              highlights are one argument about the place, made to everybody,
              and this panel is a request made to one person by name. An
              argument is not interrupted halfway to be asked a favour.

              So it comes after the argument ends and before the facts
              begin — which is also where the eye is already looking for
              something to do. */}
          <LocalGuidePanel
            place={place}
            onOpen={() => navigation.navigate('Gallery', { slug: place.slug })}
            testID="guide-panel"
          />

          {/* What guests said, after the desk's word and before the
              facts — `GuestReviews` has why there. */}
          {/* A guest's name opens their page where this stack has one
              (Explore, Collections, Profile). The plan's and the trip's
              stacks do not register it, and a press there would bubble
              to another tab (`nav.test`); there the name does not press. */}
          <GuestReviews
            slug={place.slug}
            scored={place}
            onPerson={navigation.getState?.()?.routeNames?.includes('Person')
              ? (handle) => toPerson(navigation, handle)
              : undefined}
          />

          {/* ── info card ── */}
          <InfoCard place={place} address={address} tz={cityTz(cities, place.city_id)} />

        </View>
      </ScrollView>
      <PlaceDock visible={dock.dock} place={place} name={name.title} checkin={checkin} onSave={() => save(place)} />
    </View>
  );
}
