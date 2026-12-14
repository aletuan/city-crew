// The body of a list: the kinds' row on the card, each place in the list
// or the grid, the empty list, the dock, and the two sheets.
//
// Out of `CollectionDetailScreen` on 23 Nov 2026, the fourth and last
// step of F1 in the 22 Nov code review. Each piece here was a ternary or
// two in the screen's render; each is now drawn by something that knows
// only what it draws. The screen still decides when each appears and
// owns every press. The reasoning moved with the code unchanged.

import React from 'react';
import { Pressable, Text, View } from 'react-native';
import ActionSheet, { SheetRows, type SheetAction } from '../../components/ActionSheet';
import { DockOffer, DockSlot } from '../../components/DockSlot';
import { AddPill } from '../../components/add';
import { KindPills } from '../../components/KindPill';
import { Empty, RoundIconButton } from '../../components/ui';
import { Glyph, ICON } from '../../components/ui/glyph';
import type { useListDrag } from '../../components/useListDrag';
import { categoriesOf } from '../../lib/categories';
import { useI18n } from '../../lib/i18n';
import type { Place } from '../../lib/types';
import { DraggableCard, DraggableTile, StillCard, StillTile } from './cells';
import { OwnEmpty } from './OwnEmpty';
import { sendRows, ShareHead } from './Share';
import { HINT_SLOP, s } from './styles';
import { colors } from '../../theme';
import type { useKindFilter } from './useKindFilter';

type Drag = ReturnType<typeof useListDrag>;
type Kinds = ReturnType<typeof useKindFilter>;

/** The kinds a list holds, and "4 of 11 · Clear" while a chip narrows it.
 *  The way to the list's map stood at this row's end from 8 Dec 2026 and
 *  is on the card's last row since the 10th (`head` › `ListFoot`). */
export function KindRow({ members, kinds, filters, chosen, narrowed, pick, kept, setPicked }: {
  members: Place[];
} & Pick<Kinds, 'kinds' | 'filters' | 'chosen' | 'narrowed' | 'pick' | 'kept' | 'setPicked'>) {
  const { t } = useI18n();
  return kinds.length > 0 ? (
    <View style={s.kindsBlock}>
      <KindPills
        kinds={kinds}
        chosen={chosen}
        onPick={filters ? pick : undefined}
        bare
        testID="collection-kinds"
      />
      {narrowed ? (
        <View style={s.filterCount}>
          <Text style={s.filterCountText} testID="collection-filter-count">
            {t(
              `${kept} of ${members.length} places`,
              `${kept} trên ${members.length} địa điểm`,
              `${members.length}件中${kept}件`,
              `${members.length} 个地点中的 ${kept} 个`, `${members.length} 個地點中的 ${kept} 個`,
            )}
          </Text>
          <Text style={s.filterCountText}>·</Text>
          <Pressable
            onPress={() => setPicked([])}
            hitSlop={12}
            accessibilityRole="button"
            testID="collection-filter-clear"
          >
            <Text style={s.filterClear}>{t('Clear', 'Bỏ lọc', '解除', '清除', '清除')}</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  ) : null;
}

/**
 * The way out of the arranging mode (`useListEdit`): a tick, the
 * toolbar's "Done" since iOS 26. On the cover it wears the cover's glass,
 * as the camera it stands in for does; on the page's ground it is bare,
 * as every round control there is.
 *
 * The owner's sketch had the word "Xong" in a pill. The bar's other
 * controls are all discs of one size, and a pill among them would be the
 * one shape of its kind on the screen; VoiceOver reads the word.
 */
const CAMERA_BOX = { marginRight: -4 };

export function DoneTick({ onPress, glass }: { onPress: () => void; glass?: React.ComponentProps<typeof RoundIconButton>['glass'] }) {
  const { t } = useI18n();
  return (
    <RoundIconButton
      icon="checkmark" size={ICON.nav} {...(glass ? { glass } : { bare: true })} onPress={onPress}
      // Where the camera stands on the cover, to the point (the screen's `cameraBox`).
      style={glass ? CAMERA_BOX : undefined}
      label={t('Done', 'Xong', '完了', '完成', '完成')} testID="collection-bar-done"
    />
  );
}

/**
 * The line over the places that says one can be held — `useListArrange`,
 * "the line that says so", has who sees it and when it goes. The accent's
 * tint, as "Add place" is: the two things in the list that are not places.
 *
 * The words are the secondary ink and the two glyphs the accent, as the
 * plus on "Add place" is. It shipped for an hour in `accentInk` (14 Dec
 * 2026, seen by the owner on a phone): that ink is measured on the
 * accent's solid fill, and on the tint it is the ground's own colour,
 * 1.05 to 1.4:1 on fifteen of the twenty looks. On the tint over the
 * page the secondary ink is 5.29:1 at its lowest (Chocolate) and the
 * accent 4.14 (Paper): the accent clears a glyph's 3:1 on every look and
 * misses type's 4.5 on three, so it is not the words' (`theme.test.ts`).
 */
export function ArrangeHint({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  return (
    <View style={s.hint} testID="collection-arrange-hint">
      {/* The four arrows: a tile goes across as well as up and down. It
          was a ring with a dot, a touch as a design drawing marks one,
          and read on a phone as a ticked radio button (owner, 14 Dec
          2026). Weighed against the ⋯ row's two arrows, which only go
          up and down, and against no glyph at all; the owner chose this
          from the three drawn on his own screen. */}
      <Glyph name="move-outline" size={ICON.action} color={colors.accent} />
      <Text style={s.hintText}>
        {t('Hold a place to arrange or remove it', 'Giữ một ô để sắp xếp hoặc gỡ', '長押しで並べ替え・削除', '长按地点可排序或移除', '長按地點可排序或移除')}
      </Text>
      <Pressable
        onPress={onClose} hitSlop={HINT_SLOP} accessibilityRole="button"
        accessibilityLabel={t('Close', 'Đóng', '閉じる', '关闭', '關閉')} testID="collection-arrange-hint-close"
      >
        <Glyph name="close" size={ICON.action} color={colors.accent} />
      </Pressable>
    </View>
  );
}

/** The chosen kind a place answers to, the first in the card's order:
 *  what its card names while a chip narrows the list. */
export const chipFor = (item: Place, kinds: Kinds['kinds'], chosen: Kinds['chosen']) =>
  kinds.find((k) => chosen.includes(k) && categoriesOf(item).includes(k)) ?? null;

/** One place in the list or the grid, held still or ready to be moved.
 *  A function, not a component, so the list's cells are what they were. */
export function placeCell({
  item, index, grid, canArrange, count, tile, styleOf, openPlace, step, onLift, onRelease, onPitch, chip, arranging, remove,
}: {
  item: Place;
  index: number;
  grid: boolean;
  canArrange: boolean;
  count: number;
  tile: number;
  styleOf: Drag['styleOf'];
  openPlace: (slug: string) => void;
  step: (index: number, by: -1 | 1) => void;
  onLift: Drag['onLift'];
  onRelease: Drag['onRelease'];
  onPitch: Drag['onPitch'];
  chip: string | null;
  /** The arranging mode, and what its ✕ does (`useListEdit`). */
  arranging: boolean;
  remove: (slug: string) => void;
}) {
  if (grid) {
    return canArrange
      ? (
        <DraggableTile
          place={item}
          index={index}
          count={count}
          size={tile}
          style={styleOf(index)}
          onOpen={openPlace}
          onStep={step}
          onLift={onLift}
          onRelease={onRelease}
          arranging={arranging}
          onRemove={remove}
        />
      )
      : <StillTile place={item} index={index} size={tile} onOpen={openPlace} />;
  }
  return canArrange
    ? (
      <DraggableCard
        place={item}
        index={index}
        count={count}
        style={styleOf(index)}
        onOpen={openPlace}
        onStep={step}
        onLift={onLift}
        onRelease={onRelease}
        onPitch={onPitch}
        arranging={arranging}
        onRemove={remove}
      />
    )
    // By position, mine or not, so a smoke flow opens the first
    // place whichever card shape the list is drawn with.
    // Narrowed, the card names the chosen kind it answers to —
    // the first of them in the card's order — as the pin and
    // card do under a chip on Explore.
    : (
      <StillCard
        place={item}
        index={index}
        onOpen={openPlace}
        chip={chip}
      />
    );
}

/** A list with no places: the owner is handed the way to add one. */
export function ListEmpty({ owned, onAdd }: { owned: boolean; onAdd: () => void }) {
  const { t } = useI18n();
  return owned
    // One message, not two. The reference stacks "No places in this
    // collection yet." above a card that says the same thing again.
    ? <OwnEmpty onAdd={onAdd} />
    : <Empty text={t(
      'No places in this collection yet.',
      'Bộ sưu tập này chưa có địa điểm nào.',
      'このコレクションにはまだスポットがありません。',
      '这个合集里还没有地点。', '這個合集裡還沒有地點。',
    )} />;
}

/** The ⋯'s sheet: the acts above, the two views, the acts below. */
export function MenuSheet({ title, menu, setMenu, actsBefore, viewRows, actsAfter }: {
  title: string;
  menu: boolean;
  setMenu: (open: boolean) => void;
  actsBefore: SheetAction[];
  viewRows: SheetAction[];
  actsAfter: SheetAction[];
}) {
  const { t } = useI18n();
  const close = () => setMenu(false);
  return (
    <ActionSheet
      visible={menu}
      onClose={close}
      header={<Text style={s.sheetTitle} numberOfLines={2} accessibilityRole="header">{title}</Text>}
    >
      <SheetRows actions={actsBefore} onClose={close} />
      <Text style={s.menuSection} accessibilityRole="header">
        {t('View', 'Chế độ xem', '表示', '视图', '檢視')}
      </Text>
      <SheetRows actions={viewRows} onClose={close} />
      <SheetRows actions={actsAfter} onClose={close} />
    </ActionSheet>
  );
}

/** Who can see the list: the three answers, then the ways to send it.
 *  Drawn after the friends picker, as it always was — the picker opens
 *  in its place, and the order is what puts one over the other. */
export function WhoSeesSheet({ whoSees, setWhoSees, whoSees3 }: {
  whoSees: boolean;
  setWhoSees: (open: boolean) => void;
  whoSees3: SheetAction[];
}) {
  const { t } = useI18n();
  const close = () => setWhoSees(false);
  return (
    <ActionSheet visible={whoSees} onClose={close} header={<ShareHead />}>
      <SheetRows actions={whoSees3} onClose={close} />
      <SheetRows actions={sendRows(t)} onClose={close} />
    </ActionSheet>
  );
}

/** The dock: Plan a trip, and the second act beside it — Add for the
 *  owner, Save a copy for a visitor who may. */
export function ListDock({ dock, plan, owned, canCopy, addPlace, copy }: {
  dock: boolean;
  plan: () => void;
  owned: boolean;
  canCopy: boolean;
  addPlace: () => void;
  copy: () => void;
}) {
  const { t } = useI18n();
  return (
    <DockSlot visible={dock} onPress={plan} accessibilityRole="button" testID="collection-dock">
      <DockOffer
        icon="paw"
        title={t('Plan a trip', 'Lên kế hoạch', 'プランを立てる', '规划行程', '規劃行程')}
        // Short enough for one line beside the widest pill. "Dùng danh
        // sách này cho chuyến đi" was cut to "…cho ch…" beside "Lưu bản
        // sao" on the owner's phone (17 Oct 2026): about 23 characters
        // fit there, fewer on a 375pt screen. "Danh sách này" was the
        // part the screen already says.
        sub={t('Use it for a trip', 'Dùng cho chuyến đi', '旅の計画に使う', '用于规划行程', '用於規劃行程')}
      />
      {owned ? (
        <AddPill
          label={t('Place', 'Địa điểm', 'スポット', '地点', '地點')}
          accessibilityLabel={t('Add place', 'Thêm địa điểm', 'スポットを追加', '添加地点', '新增地點')}
          onPress={addPlace}
          testID="collection-dock-add"
        />
      ) : canCopy ? (
        <AddPill
          icon="copy-outline"
          label={t('Save a copy', 'Lưu bản sao', 'コピーを保存', '保存副本', '儲存副本')}
          onPress={copy}
          testID="collection-dock-copy"
        />
      ) : null}
    </DockSlot>
  );
}
