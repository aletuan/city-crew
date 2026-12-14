// Place detail — the photographs as a square to the screen's edges, the
// way back on them in a disc of glass and the name and Google's score at
// their foot; the page risen over them as a sheet: Check in, Directions
// and Save as one pill, the highlights and the place's kinds under
// them, the guests' reviews, and one grouped card of Address / Hours / Call / Website rows,
// the weekly table folded behind the open-now line. Once the head has
// scrolled away its actions are under the name in the bar (`placeDetail/Actions`).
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
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  ScrollView,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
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
import LocalGuidePanel from '../components/LocalGuidePanel';
import { useEdgeSwipeBack } from '../components/useListDrag';
import { toPerson, type Nav, type RootRoute } from '../nav';
import { BlurbCard } from './placeDetail/BlurbCard';
import { GuestReviews } from './placeDetail/GuestReviews';
import { InfoCard } from './placeDetail/InfoCard';
import { usePhotoPage, usePlaceLookup } from './placeDetail/usePlacePage';
import { CoverBar, usePastCover } from './person/Bar';
import type { CheckinControl } from './placeDetail/CheckinPill';
import { PlaceActions, useStuckActions } from './placeDetail/Actions';
import { heroHeight, PlaceHero, PlaceNext } from './placeDetail/Hero';
import { placeIn } from '../lib/placeTrail';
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
  // The page's pill of actions, again under the name once it has gone
  // under the bar; and the page's check-in button, lent to it — `Actions`.
  const stuck = useStuckActions({ heroH, barScroll: bar.onScroll, scroll: bar.scroll });
  const [checkin, setCheckin] = useState<CheckinControl | null>(null);
  // The photograph the whole screen shows — `PlaceHero`'s `viewing`.
  const [viewing, setViewing] = useState<number | null>(null);
  // The list the place was opened from, and the way to another of its
  // places from over the photographs (`Trail`).
  //
  // This screen becomes that place's: its slug is set on the route it
  // already has, and the photographs go to the new place's first. Nothing
  // is pushed or replaced, so the photographs never come down — the
  // first cut replaced the screen, and on the owner's phone the old
  // place's page showed for half a second between two places'
  // photographs (recording, 29 Nov 2026: five frames of ten a second).
  // The way back is still the list, and closing the photographs lands
  // on the place they are of.
  const { trail } = route.params;
  // ── walking the list from the bar (owner, 5 Dec 2026) ──
  //
  // The bar's right corner goes to the list's next place (`PlaceNext`),
  // and its way back undoes that before it leaves: one press back for
  // each place walked to, then the list. "Back, or to the place before"
  // is the owner's sentence, and it is read as the places this reader
  // came through — not the trail's order — so somebody who opened the
  // fifth place from the grid goes back to the grid, and somebody who
  // jumped from the first to the ninth over the photographs goes back
  // to the first. The swipe from the screen's edge is the navigator's
  // and still leaves for the list in one.
  //
  // A ref and not state: nothing is drawn from it, and it must not
  // outlive the screen.
  const walked = useRef<string[]>([]);
  const go = (slug: string) => {
    walked.current.push(route.params.slug);
    navigation.setParams({ slug });
  };
  // From over the photographs, which stay up on the new place's first.
  const toPlace = (slug: string) => {
    go(slug);
    setViewing(0);
  };
  const back = () => {
    const from = walked.current.pop();
    if (from) navigation.setParams({ slug: from });
    else navigation.goBack();
  };
  // The page under the photographs starts at its top for the new place,
  // unseen. Its body is keyed on the place below, so nothing a reader
  // did to one place's page — an address opened, a review's heart — is
  // found on the next's.
  const pageRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [holding, setHolding] = useState(false);
  const [arrangeable, setArrangeable] = useState(false);
  useEdgeSwipeBack(navigation, arrangeable);
  const shownSlug = route.params.slug;
  useEffect(() => { pageRef.current?.scrollTo({ y: 0, animated: false }); }, [shownSlug]);
  const { place, loading, photosPending } = usePlaceLookup(route.params.slug);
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
  // The place after this one in the list it was opened from, if any.
  const here = placeIn(trail, place.slug);
  const next = here !== null ? trail?.places[here + 1] : undefined;

  return (
    // The photograph runs under the clock; the bar floats over it. The
    // bottom is cleared by `tabClearance`.
    <View style={s.screen}>
      <AmbientWarmth style={{ top: heroH, height: 620 }} />
      <CoverBar
        bar={bar}
        ids="detail"
        title={name.title}
        onBack={back}
        backTestID="detail-back"
        ownGlass
        // The way to the list's next place, while there is one; the
        // zoom is on the photograph's foot (`PlaceHero`). Save is in the
        // pill, on the page and here.
        tools={next ? <PlaceNext name={next.name} onGo={() => go(next.slug)} glass={bar.glass} /> : null}
        under={stuck.stuck ? (
          <Animated.View style={[s.stuck, stuck.style]} testID="detail-stuck">
            <PlaceActions place={place} lent={checkin} onSave={() => save(place)} compact />
          </Animated.View>
        ) : null}
      />
      <ScrollView
        ref={pageRef}
        testID={`detail-place-${place.slug}`}
        // Held still while a review's photo is up to be moved, so the drag
        // and the scroll never answer the same finger (`ReviewPhotos`).
        scrollEnabled={!holding}
        contentContainerStyle={{ paddingBottom: tabClearance }}
        showsVerticalScrollIndicator={false}
        onScroll={stuck.onScroll}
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
          place={place} name={fullName} title={name.title} width={width} height={heroH}
          page={photoIndex} onPage={setPhotoIndex} scrollKey={pageKey}
          viewing={viewing} onViewing={setViewing}
          trail={trail} onGo={toPlace} photosPending={photosPending}
        />

        <View style={s.body} key={place.slug}>
          {/* The sheet opens on what there is to do: Check in,
              Directions and Save, one pill (`ScoreRow`). The name and the score are on the
              photograph (`PlaceHero`), the kinds under the highlights.
              Measured, here and at the pill, so the bar's copy comes in
              as the pill meets the bar's foot (`useStuckActions`). */}
          <View onLayout={stuck.onHeadLayout} testID="detail-head">
            <ScoreRow
              place={place} name={fullName} cover={coverUri}
              cityId={place.city_id ?? city?.id ?? null} askToSignIn={askToSignIn}
              onCheckin={setCheckin}
              onSave={() => save(place)} saveAnchor={saveAnchor}
              onPillLayout={stuck.onPillLayout}
            />
          </View>

          {/* The desk's words, and the place's kinds as their foot: every
              category, as a dot in the kind's colour and its name — the
              card in a list says "● Cà phê | +1" because its line has
              room for one, and this is where the "+1" is named (owner,
              15 Oct 2026). In `kindsInOrder`: the pin's category first,
              then the filter row's order. `BlurbCard` has where they
              stand for a place with no words. */}
          <BlurbCard place={place} kinds={kindOrder} />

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
            onHold={setHolding}
            onArrangeable={setArrangeable}
            onPerson={navigation.getState?.()?.routeNames?.includes('Person')
              ? (handle) => toPerson(navigation, handle)
              : undefined}
          />

          {/* ── info card ── */}
          <InfoCard place={place} address={address} tz={cityTz(cities, place.city_id)} />

        </View>
      </ScrollView>
    </View>
  );
}
