import React from 'react';
import { View } from 'react-native';
import { DarkTheme, NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppStatusBar } from './src/components/ui/surfaces';
import {
  SpaceGrotesk_500Medium, SpaceGrotesk_600SemiBold, SpaceGrotesk_700Bold, useFonts,
} from '@expo-google-fonts/space-grotesk';
import { Lora_500Medium_Italic } from '@expo-google-fonts/lora';
import { AuthProvider } from './src/lib/auth';
import { CityProvider } from './src/lib/city';
import { I18nProvider, useI18n } from './src/lib/i18n';
import { ThemeProvider, useScheme } from './src/lib/theme';
import { landingState } from './src/lib/look';
import { holdingFirstFrame } from './src/lib/boot';
import { FlagsSync } from './src/lib/flagsSync';
import { CommentQuickProvider } from './src/components/CommentQuick';
import { startupTrace } from './src/lib/trace';
import { CatalogProvider } from './src/lib/catalog';
import { CrewProvider } from './src/lib/crew';
import { InvitationsProvider } from './src/lib/invitations';
import { MyTripsProvider } from './src/lib/mytrips';
import { CheckinsProvider } from './src/lib/checkins';
import { ReminderSync } from './src/lib/reminderSync';
import { GuideGrantSync } from './src/lib/useGuideGrant';
import { SessionNavSync } from './src/lib/sessionNavSync';
import { ThemeAccountSync } from './src/lib/themeAccountSync';
import { RewardsProvider } from './src/lib/rewards';
import { NoticeProvider } from './src/lib/notice';
import { FreshNewsProvider } from './src/lib/freshNews';
import { SaveProvider } from './src/lib/save';
import SaveSheets from './src/components/SaveSheets';
import VisitUploads from './src/components/VisitUploads';
import { colors } from './src/theme';
import { fireHaptic } from './src/components/ui';
import FloatingTabBar from './src/components/FloatingTabBar';
import RewardBanner from './src/components/RewardBanner';
import NoticeBar from './src/components/NoticeBar';
import { AppBoundary, ScreenBoundary } from './src/components/ScreenBoundary';
import WelcomeSheet from './src/components/WelcomeSheet';
import ReminderAskSheet from './src/components/ReminderAskSheet';
import ShareShield from './src/components/ShareShield';
import { SignupTourProvider } from './src/components/SignupTour';
import { TabBarDuckProvider } from './src/components/tabBarDuck';
import { detailAnimation } from './src/lib/coverMorph';
import { goTo, navRef, type RootStackParamList } from './src/nav';
import ExploreScreen from './src/screens/ExploreScreen';
import SearchScreen from './src/screens/SearchScreen';
import AddPlaceScreen from './src/screens/AddPlaceScreen';
import PlaceDetailScreen from './src/screens/PlaceDetailScreen';
import GalleryScreen from './src/screens/GalleryScreen';
import CollectionsScreen from './src/screens/CollectionsScreen';
import CollectionFormScreen from './src/screens/CollectionFormScreen';
import CollectionDetailScreen from './src/screens/CollectionDetailScreen';
import CollectionActivityScreen from './src/screens/CollectionActivityScreen';
import CollectionMapScreen from './src/screens/CollectionMapScreen';
import CommentsScreen from './src/screens/CommentsScreen';
import CollectionStatsScreen from './src/screens/CollectionStatsScreen';
import PersonScreen from './src/screens/PersonScreen';
import IdeasScreen from './src/screens/IdeasScreen';
import SketchingScreen from './src/screens/SketchingScreen';
import PlanOptionsScreen from './src/screens/PlanOptionsScreen';
import PlanEditScreen from './src/screens/PlanEditScreen';
import TripsScreen from './src/screens/TripsScreen';
import TripDetailScreen from './src/screens/TripDetailScreen';
import TripInvitationScreen from './src/screens/TripInvitationScreen';
import ProfileScreen from './src/screens/ProfileScreen';
import MeScreen from './src/screens/MeScreen';
import SignInScreen from './src/screens/SignInScreen';
import SignUpScreen from './src/screens/SignUpScreen';
import ForgotPasswordScreen from './src/screens/ForgotPasswordScreen';
import EditProfileScreen from './src/screens/EditProfileScreen';
import DeleteAccountScreen from './src/screens/DeleteAccountScreen';
import CrewScreen from './src/screens/CrewScreen';
import ActivityScreen from './src/screens/ActivityScreen';
import VisitedScreen from './src/screens/VisitedScreen';

// The trace's own zero is when `lib/trace` evaluates, early in the bundle;
// this line runs once the whole import graph above has been evaluated, so
// the gap between the two is roughly what requiring the app costs.
startupTrace.mark('bundle:evaluated');

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator<RootStackParamList>();

const stackOptions = { headerShown: false, contentStyle: { backgroundColor: colors.bg } } as const;

// How a collection's page comes in depends on what opened it: see
// `detailAnimation`.
const detailOptions = ({ route }: { route: { params: RootStackParamList['CollectionDetail'] } }) => (
  { animation: detailAnimation(route.params?.from) }
);

// Search dissolves in rather than sliding (owner, 28 Nov 2026). It is a
// mode, not a place under the page it was opened from: its only way out
// is Cancel in its own box, there is no back control to point left, and
// a page sliding in from the right says "one level down" of a screen
// that is not below anything. The same in every stack that holds it.
//
// The owner's reference blurred the page out and the menu in (about
// 330ms to open and 300 to close, read off a 60fps recording of it). The
// blur is left out: a native stack cannot blur the page that is leaving,
// and that app's ground is near black, where a blur hides everything —
// Explore's is a photograph. `fade` is the stack's own cross-fade.
// Not seen on a phone.
const searchOptions = { animation: 'fade' } as const;

// A catch around every screen, so a render that throws takes its own
// screen with it and nothing else — the tab bar is outside it, and the
// reader can walk away to another tab. See `components/ScreenBoundary`.
// Fitted here once rather than inside twenty-odd screens, which is what
// `screenLayout` is for.
const screenLayout = ({ children, navigation }: {
  children: React.ReactNode;
  navigation: { canGoBack: () => boolean; goBack: () => void };
}) => <ScreenBoundary navigation={navigation}>{children}</ScreenBoundary>;

// Each tab owns its stack, so detail screens keep the bottom tab bar visible.
// Ideas got a stack of its own when the sketching screen arrived: it is a
// screen the reader can back out of, not a modal, and the tab bar stays.
function IdeasStack() {
  return (
    <Stack.Navigator screenOptions={stackOptions} screenLayout={screenLayout}>
      <Stack.Screen name="IdeasHome" component={IdeasScreen} />
      <Stack.Screen name="Sketching" component={SketchingScreen} />
      {/* Dissolve rather than slide. The sketching screen hands this one
          a mark the reader has been watching for five seconds — the paw
          on each plan's first stop — and a page sliding in over another
          says "a new screen", which is the opposite of what that mark is
          for. Cross-faded, the paw reads as the same object arriving
          somewhere. This is the only push in the app that carries
          anything across, so it is the only one that changes. */}
      <Stack.Screen
        name="PlanOptions"
        component={PlanOptionsScreen}
        options={{ animation: 'fade' }}
      />
      <Stack.Screen name="PlanEdit" component={PlanEditScreen} />
      {/* The editor names a place on every card and opens it. Without this
          the navigate finds no handler here, bubbles up to the tabs, and
          lands in whichever stack does have it — so tapping a stop in your
          plan switched to the Explore tab, and Back returned there instead
          of to the plan you were still editing. Same rule the Explore
          stack states about CollectionForm: a screen can only navigate to
          screens its own stack has. */}
      <Stack.Screen name="PlaceDetail" component={PlaceDetailScreen} />
      <Stack.Screen name="Gallery" component={GalleryScreen} />
    </Stack.Navigator>
  );
}

function TripsStack() {
  return (
    <Stack.Navigator screenOptions={stackOptions} screenLayout={screenLayout}>
      <Stack.Screen name="TripsHome" component={TripsScreen} />
      <Stack.Screen name="TripDetail" component={TripDetailScreen} />
      <Stack.Screen name="TripInvitation" component={TripInvitationScreen} />
      {/* And here for the same reason: a saved trip lists places and each
          one opens. */}
      <Stack.Screen name="PlaceDetail" component={PlaceDetailScreen} />
      <Stack.Screen name="Gallery" component={GalleryScreen} />
    </Stack.Navigator>
  );
}

function ExploreStack() {
  return (
    <Stack.Navigator screenOptions={stackOptions} screenLayout={screenLayout}>
      <Stack.Screen name="ExploreHome" component={ExploreScreen} />
      <Stack.Screen name="Search" component={SearchScreen} options={searchOptions} />
      <Stack.Screen name="AddPlace" component={AddPlaceScreen} />
      <Stack.Screen name="PlaceDetail" component={PlaceDetailScreen} />
      <Stack.Screen name="Gallery" component={GalleryScreen} />
      {/* The Explore shelf opens collections in place, keeping the tab. */}
      <Stack.Screen name="CollectionDetail" component={CollectionDetailScreen} options={detailOptions} />
      {/* Registered here only because CollectionDetail is: a screen that
          lives in two stacks can only navigate to screens both of them
          have. Its owner actions should never fire from this side — the
          Explore shelf shows public lists — but "should never" is not a
          thing to leave a crash behind. */}
      <Stack.Screen name="CollectionForm" component={CollectionFormScreen} />
      {/* And its activity page, by the same rule: the link is drawn on
          your own list only, and your own public list is on this shelf
          too. */}
      <Stack.Screen name="CollectionActivity" component={CollectionActivityScreen} />
      <Stack.Screen name="CollectionMap" component={CollectionMapScreen} />
      {/* And the statistics its activity page opens, for the same reason. */}
      <Stack.Screen name="CollectionStats" component={CollectionStatsScreen} />
      {/* A list's thread of comments: its door is on the list's page, so
          it is in every stack that page is. */}
      <Stack.Screen name="Comments" component={CommentsScreen} />
      <Stack.Screen name="Person" component={PersonScreen} />
      {/* A person's page is in three stacks, and on your own it offers
          "Add a bio" (16 Nov 2026), which opens this form. By the rule
          above — a screen in several stacks can only navigate to what all
          of them have — the form is in all three, and Back from it is the
          page it was opened from. */}
      <Stack.Screen name="EditProfile" component={EditProfileScreen} />
    </Stack.Navigator>
  );
}

function CollectionsStack() {
  return (
    <Stack.Navigator screenOptions={stackOptions} screenLayout={screenLayout}>
      <Stack.Screen name="CollectionsHome" component={CollectionsScreen} />
      <Stack.Screen name="CollectionForm" component={CollectionFormScreen} />
      <Stack.Screen name="CollectionDetail" component={CollectionDetailScreen} options={detailOptions} />
      {/* Who liked and copied a list of yours: its card's "View activity",
          and the figures that page's "Statistics" opens. */}
      <Stack.Screen name="CollectionActivity" component={CollectionActivityScreen} />
      <Stack.Screen name="CollectionMap" component={CollectionMapScreen} />
      <Stack.Screen name="CollectionStats" component={CollectionStatsScreen} />
      {/* A list's thread of comments: its door is on the list's page, so
          it is in every stack that page is. */}
      <Stack.Screen name="Comments" component={CommentsScreen} />
      <Stack.Screen name="Person" component={PersonScreen} />
      {/* For the page's "Add a bio" — see the note in the Explore stack. */}
      <Stack.Screen name="EditProfile" component={EditProfileScreen} />
      <Stack.Screen name="PlaceDetail" component={PlaceDetailScreen} />
      <Stack.Screen name="Gallery" component={GalleryScreen} />
      {/* Opened from a list to add places to it, and back is the list. */}
      <Stack.Screen name="Search" component={SearchScreen} options={searchOptions} />
    </Stack.Navigator>
  );
}

function ProfileStack() {
  return (
    <Stack.Navigator screenOptions={stackOptions} screenLayout={screenLayout}>
      {/* Your own page, or the guest's hub — `MeScreen`. Account, which
          stood here until 19 Nov 2026, is a page over it. */}
      <Stack.Screen name="ProfileHome" component={MeScreen} />
      <Stack.Screen name="Account" component={ProfileScreen} />
      <Stack.Screen name="SignIn" component={SignInScreen} />
      <Stack.Screen name="SignUp" component={SignUpScreen} />
      <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
      <Stack.Screen name="EditProfile" component={EditProfileScreen} />
      {/* The last row on the profile, and its own screen — see the note
          at the top of it for why it is not the two alerts it replaced. */}
      <Stack.Screen name="DeleteAccount" component={DeleteAccountScreen} />
      {/* Friends live under Profile: they are a fact about the account,
          not about any city, and the card that opens them sits here. */}
      <Stack.Screen name="Crew" component={CrewScreen} />
      <Stack.Screen name="Activity" component={ActivityScreen} />
      {/* The visits, by month. Its rows open a place, which the stack
          already has for the detail's sake. */}
      <Stack.Screen name="Visited" component={VisitedScreen} />
      {/* Activity's applause rows open the list that earned the like,
          so the stack needs the detail — and the rule the Explore stack
          states follows it here: a screen registered in several stacks
          can only navigate to screens all of them have, so the detail
          brings its form and its place screen with it. */}
      <Stack.Screen name="CollectionDetail" component={CollectionDetailScreen} options={detailOptions} />
      <Stack.Screen name="CollectionForm" component={CollectionFormScreen} />
      <Stack.Screen name="CollectionActivity" component={CollectionActivityScreen} />
      <Stack.Screen name="CollectionMap" component={CollectionMapScreen} />
      <Stack.Screen name="CollectionStats" component={CollectionStatsScreen} />
      {/* A list's thread of comments: its door is on the list's page, so
          it is in every stack that page is. */}
      <Stack.Screen name="Comments" component={CommentsScreen} />
      <Stack.Screen name="Person" component={PersonScreen} />
      <Stack.Screen name="PlaceDetail" component={PlaceDetailScreen} />
      <Stack.Screen name="Gallery" component={GalleryScreen} />
      <Stack.Screen name="Search" component={SearchScreen} options={searchOptions} />
    </Stack.Navigator>
  );
}

function Tabs() {
  const { t } = useI18n();
  // Five names into five cells about 70pt wide, now that the island shows
  // them rather than only speaking them. Latin script fits: "Collections"
  // and "Bộ sưu tập" both set to roughly 55pt at 11. Japanese does not,
  // because a CJK glyph is close to a full em — コレクション and
  // プロフィール are six characters each, near enough 66pt, and would
  // have been the two captions that clipped.
  //
  // So those two shortened rather than the type shrinking, which would
  // have cost every language a point of legibility to rescue one. 保存 is
  // what a Japanese app calls what sits behind a bookmark and マイページ
  // is what it calls the account tab; neither is a translation of the
  // English so much as the word that was already there.
  //
  // The first two captions moved one tab to the left on 2 Oct 2026, on
  // the owner's word, in two steps. The catalog tab had worn "Explore" /
  // "Khám phá" and now says what it holds — "Places", the noun the rest
  // of the app uses for its rows. The planning tab had worn "Ideas" / "Ý
  // tưởng", and the word that had just come free fits it better than it
  // ever fit a list: four questions and three plans is where a reader
  // goes to find out what to do with an evening, which is what "khám phá"
  // means, where the catalog is where they go to look something up. (The
  // Trips empty state had been calling the same tab "Gợi ý" in
  // Vietnamese, a third name; it follows the caption now.)
  //
  // Widths: "Địa điểm" and "Khám phá" are each eight characters, the 55pt
  // the cell gives a Latin caption; スポット and 探索 are four and two
  // glyphs, under the six that clipped. The routes are still `Ideas` and
  // `Explore` in code — a name in a navigator is an identifier, and every
  // `navigate('Explore')` would have changed for no reader's benefit.
  const labels: Record<string, string> = {
    Ideas: t('Explore', 'Khám phá', '探索'),
    Explore: t('Places', 'Địa điểm', 'スポット'),
    Trips: t('Trips', 'Chuyến đi', '旅程'),
    Collections: t('Collections', 'Bộ sưu tập', '保存'),
    // The tab is Account (owner, 17 Nov 2026), and the page other people
    // open is the Profile — "Trang cá nhân", the name Vietnamese readers
    // already have for the page a person shows the world. Until then the
    // tab was "Cá nhân" and that page "Hồ sơ", which had the two the
    // wrong way round: email, theme, language and delete live here. The
    // route keeps its name; nothing a reader sees is the route.
    //
    // And Profile again since 19 Nov 2026: the tab opens your own Profile
    // now, with Account a page under it (`MeScreen`), so the tab wears the
    // name of the page it opens. The bar shows no words; this is what
    // VoiceOver says.
    Profile: t('Profile', 'Trang cá nhân', 'プロフィール'),
  };
  return (
    <Tab.Navigator
      initialRouteName="Explore"
      screenListeners={{ tabPress: () => fireHaptic('selection') }}
      // The bar itself is a component now — a floating island that ducks
      // while you scroll. `title` is the one string it needs: the caption
      // it draws and the name it reads to VoiceOver are the same word,
      // which is the point.
      tabBar={(props) => <FloatingTabBar {...props} />}
      screenOptions={({ route }) => ({
        headerShown: false,
        title: labels[route.name],
      })}
    >
      <Tab.Screen name="Ideas" component={IdeasStack} />
      <Tab.Screen name="Explore" component={ExploreStack} />
      <Tab.Screen name="Trips" component={TripsStack} />
      <Tab.Screen name="Collections" component={CollectionsStack} />
      <Tab.Screen name="Profile" component={ProfileStack} />
    </Tab.Navigator>
  );
}

// React Navigation types its palette as strings, so the dynamic pairs go
// in through a cast. They land in ordinary style props, which resolve a
// dynamic colour the same as any other.
const navTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: colors.bg as string,
    card: colors.bgElevated as string,
    text: colors.text as string,
  },
};

/** Everything below the theme, so the scheme is readable from here down. */
function Root() {
  const { ready, resume } = useScheme();
  // Display type and the quote face — see theme.ts. Until the faces are
  // ready the app holds on its own ground colour rather than rendering
  // titles in the system font and swapping them a frame later, which
  // reads as a glitch.
  // The same hold covers the stored scheme: a dark-mode reader seeing a
  // white flash on every launch would be a worse bug than having no setting.
  //
  // `fontError` is read, not discarded. It was discarded, and a font that
  // failed to load therefore left the hold in place forever — a white screen
  // on launch with nothing said about it. `holdingFirstFrame` is where that
  // decision lives now, and where a test can reach it.
  const [fontsLoaded, fontError] = useFonts({
    SpaceGrotesk_500Medium, SpaceGrotesk_600SemiBold, SpaceGrotesk_700Bold,
    Lora_500Medium_Italic,
  });
  // Trace marks in a render body, deliberately: `mark` logs once per name
  // and ignores repeats, so a re-render costs an array scan and nothing
  // else. An effect would mark a frame later than the truth.
  if (ready) startupTrace.mark('theme:ready');
  if (fontsLoaded || fontError) startupTrace.mark('fonts:settled');
  if (holdingFirstFrame({ fontsLoaded, fontsFailed: !!fontError, themeReady: ready })) {
    return <View style={{ flex: 1, backgroundColor: colors.bg }} />;
  }
  startupTrace.mark('first-frame:released');

  return (
    // Gesture handler wants to own the root view: swipe-to-reveal on the
    // collection rows is its gesture, and on Android nothing outside this
    // wrapper receives one at all.
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        {/* The last catch: only a failure outside every screen — the tab
            bar, a provider — reaches it. Inside the safe-area provider so
            its message can keep clear of the notch. */}
        <AppBoundary>
        <AuthProvider>
          <I18nProvider>
            <CityProvider>
              {/* A launch that is a theme's restart opens on the tab the
                  reader left (`landingState`); any other, wherever the
                  navigators would have put them. */}
              <NavigationContainer theme={navTheme} ref={navRef} initialState={landingState(resume)}>
                {/* Dark type on paper, light type on charcoal — the one
                    thing the window's interface style does not carry. */}
                <AppStatusBar />
                {/* Both above the navigators: the catalog because five
                    screens read the same two lists, the save sheets
                    because they belong to no single screen — a card on
                    Explore, Search or a collection all raise the same one. */}
                <CatalogProvider>
                  {/* The crew above the navigators too, for the same
                      reason as the catalog: the tab-bar badge, Profile,
                      Activity and the Crew screen all read one copy
                      instead of fetching four. */}
                  <CrewProvider>
                    {/* And the invitations, for the third time the same
                        argument applies: the tab bar counts what is
                        waiting, the Trips screen splits the list by it,
                        and a trip's own screen draws its crew from it.
                        Inside the crew, because every invitation names a
                        friend and takes its face from that copy. */}
                    <InvitationsProvider>
                    {/* And the trips, the fourth time: the Trips tab, a
                        trip's own screen, the answer screen and Activity
                        all read the one list — and a delete on any of
                        them lands in the copy the others draw. */}
                    <MyTripsProvider>
                    {/* And the check-ins, the fifth time: the pill on a
                        place, the count on the profile and the list
                        behind it read one copy, so a visit written on
                        one is on the others without a relaunch. */}
                    <CheckinsProvider>
                    {/* The phone's trip reminders, kept to the trips the
                        reader is going on — planned, or accepted. */}
                    {/* Asks once whether this account is a local
                        guide, so the panel on a place's screen is right
                        on its first frame instead of appearing a round
                        trip later and shoving the card down. Renders
                        nothing; see `lib/guideGrant`. */}
                    <GuideGrantSync />
                    {/* The launch's switches, and again on sign in and out. */}
                    <FlagsSync />
                    <ReminderSync />
                    {/* A check-in photo that lands, or fails, after its
                        sheet has gone — see `components/VisitUploads`. */}
                    <VisitUploads />
                    {/* Cuts every tab's stack back to its first screen
                        the moment a signed-in account ends — signed out,
                        or replaced — so a detail screen of the last
                        account's private list is not still standing in
                        the Collections tab for the next one to find as
                        "Collection not found". A guest signing in keeps
                        their place; see `lib/sessionNav`. */}
                    <SessionNavSync />
                    {/* And the theme the account chose, read on sign-in
                        and put on — see `lib/themeAccountSync`. */}
                    <ThemeAccountSync />
                    <SaveProvider>
                      {/* The reader's badges and level, worked out once:
                          the tab bar's dot, Profile's sheet and the
                          banner below all read this one copy. Inside the
                          lists, check-ins, friends and trips it counts —
                          see `lib/rewards`. */}
                      <NoticeProvider>
                      <RewardsProvider>
                      {/* What is new for the reader in comments, once:
                          the last tab's dot, the bell on their own page
                          and Activity read this one copy, and Activity
                          moves its mark — see `lib/freshNews`. */}
                      <FreshNewsProvider>
                      {/* The duck state sits above the navigator: screens
                          report scrolls into it, the bar animates out of it. */}
                      {/* The field a first comment is written in, raised
                          over whatever page its bubble is on. Here, above
                          the navigator, so no screen's scroll view is its
                          parent — see `components/CommentQuick`. */}
                      <CommentQuickProvider>
                      <TabBarDuckProvider>
                        <SignupTourProvider onReplay={() => goTo('Explore', { screen: 'ExploreHome' })} getRoute={() => navRef.getCurrentRoute()?.name}><Tabs /></SignupTourProvider>
                      </TabBarDuckProvider>
                      </CommentQuickProvider>
                      </FreshNewsProvider>
                      {/* The save and sign-in sheets, after the tabs so
                          they paint over them — see `components/SaveSheets`. */}
                      <SaveSheets />
                      {/* A badge earned, said over whichever screen is
                          up; a press goes to Profile, where its sheet is
                          — see `components/RewardBanner`. */}
                      <RewardBanner onOpen={() => goTo('Profile', { screen: 'ProfileHome' })} />
                      {/* A line from the foot of the screen with one thing
                          to press — "Added to your page · View" after a
                          check-in. See `lib/notice`. */}
                      <NoticeBar onOpen={() => goTo('Profile', { screen: 'ProfileHome' })} />
                      </RewardsProvider>
                      </NoticeProvider>
                    </SaveProvider>
                    </CheckinsProvider>
                    </MyTripsProvider>
                    </InvitationsProvider>
                  </CrewProvider>
                </CatalogProvider>
              </NavigationContainer>
              {/* The one-time welcome, belonging to no screen — the same
                  argument the save sheets make. It is a plain overlay
                  rather than a Modal (see the note in the file), so it
                  sits *after* the navigators: paint order is what puts it
                  on top. Timing needs nothing either: this whole tree
                  exists only once `holdingFirstFrame` has let go, so the
                  sheet cannot arrive over the blank ground frame. */}
              <WelcomeSheet />
              <ReminderAskSheet />
            </CityProvider>
          </I18nProvider>
        </AuthProvider>
        </AppBoundary>
        {/* Last, so it paints over everything, the welcome included:
            while the system share sheet is up it takes the tap that
            closes it. See `lib/share`. */}
        <ShareShield />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

export default function App() {
  // The theme sits above everything, including the frame that waits for it.
  return (
    <ThemeProvider>
      <Root />
    </ThemeProvider>
  );
}
