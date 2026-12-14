// Who may change a list from its own page, and taking a place out of it
// there (owner, 14 Dec 2026).
//
// ── the arranging mode ──
//
// Holding a place already lifted it to be moved (`useListDrag`). Since
// 14 Dec the first hold also puts the list in a mode that outlasts the
// finger: every place wears a small dark ✕ at its top-left corner, a
// press on a place no longer opens it, and the bar's end is a tick that
// leaves the mode. It is the home screen's own gesture — hold an icon,
// the icons grow their badges — which is why the ✕ is at the left, as
// the home screen's is, and it keeps clear of the card's bookmark at
// the right. The mode itself is `useListArrange`'s; what the ✕ does is
// here.
//
// The owner's first thought was the ✕ shown only while a place is held.
// It cannot be pressed then: the finger that would press it is the one
// holding the place, and letting go puts the place down and the ✕ with
// it. So the hold starts something that stays.
//
// ── out at once, and "Undo" ──
//
// No question first. Taking a place out of a list deletes nothing — the
// place is where it was, and the list's other door (a place's own Save
// sheet, where a tick comes off) has never asked either. There the tick
// stays on screen to be put back; here the tile goes, so a line at the
// foot says what went and offers it back for six seconds (`lib/notice`).
// Weighed and left: a confirmation on every ✕, the owner's first
// thought too, which is two presses a place for somebody clearing a
// list and a question about a thing that is not lost.
//
// "Undo" puts the place back where it stood, not at the end: the member
// is added again and the order it was taken from is written after it
// (`reorder_collection` in one statement). The Save sheet's tick puts a
// place back last, which is right for a place newly kept and wrong for
// one that was sixth a moment ago.
//
// ── who ──
//
// The list's owner, and the desk on any public list (`deskMayEdit`) —
// the cover, the order and the places, the three things done from this
// page. The owner's taking out is noted as their Save sheet's is
// (`unsave`, and `save` when it is undone); the desk's is not the
// desk's taste and is not noted.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert } from 'react-native';
import {
  addPlaceToCollection, nextSortOrder, removePlaceFromCollection, reorderCollection, type Collection, type EventKind,
} from '../../lib/data';
import { useI18n } from '../../lib/i18n';
import { localized } from '../../lib/localized';
import { splitName } from '../../lib/name';
import { useNotice } from '../../lib/notice';
import { deskMayEdit } from '../../lib/place';
import type { Place } from '../../lib/types';
import { useIsEditor } from '../../lib/useGuideGrant';

export function useListEdit({ col, owned, members, copies, note }: {
  col: Collection | null | undefined;
  owned: boolean;
  members: Place[];
  /** Every copy of the list the page may be reading — `mine`, `shared`
   *  and `cols` (`useListPage`) — each asked again after a write. */
  copies: readonly { reload: () => void }[];
  note: (placeSlug: string, kind: EventKind) => void;
}) {
  const { t, lang } = useI18n();
  // Through a ref: the three are new objects on most renders, and the
  // presses below should not be.
  const all = useRef(copies);
  useEffect(() => { all.current = copies; });
  const reload = useCallback(() => { for (const c of all.current) c.reload(); }, []);
  const editor = useIsEditor();
  const edits = owned || (!!col && deskMayEdit(col, editor));
  const { say } = useNotice();

  // The places taken out and not yet gone from what the page reads: left
  // out of the list at once, and forgotten when a reload no longer holds
  // them (or holds them again, after "Undo").
  const [gone, setGone] = useState<readonly string[]>([]);
  useEffect(() => {
    setGone((g) => {
      const still = g.filter((slug) => members.some((p) => p.slug === slug));
      return still.length === g.length ? g : still;
    });
  }, [members]);
  const live = useMemo(() => (gone.length ? members.filter((p) => !gone.includes(p.slug)) : members), [members, gone]);
  const back = (slug: string) => setGone((g) => g.filter((x) => x !== slug));

  const putBack = useCallback((list: Collection, place: Place, order: readonly string[]) => {
    addPlaceToCollection(list.slug, place.slug, nextSortOrder(list), list.id)
      .then(() => reorderCollection(list.slug, [...order]))
      .then(() => { if (owned) note(place.slug, 'save'); reload(); })
      .catch((e: Error) => Alert.alert(
        t('Could not put the place back', 'Không đưa lại được địa điểm', '場所を戻せませんでした', '无法恢复该地点', '無法恢復該地點'),
        e.message,
      ));
  }, [owned, note, reload, t]);

  /** Take `place` out; `order` is the list as it stood, the place in it. */
  const remove = useCallback((place: Place, order: readonly string[]) => {
    if (!col) return;
    const list = col;
    const name = splitName(localized(place, 'name', lang)).title;
    setGone((g) => [...g, place.slug]);
    removePlaceFromCollection(list.slug, place.slug, list.id)
      .then(() => {
        if (owned) note(place.slug, 'unsave');
        reload();
        say({
          text: t(`Removed ${name}`, `Đã gỡ ${name}`, `${name}を外しました`, `已移除${name}`, `已移除${name}`),
          action: t('Undo', 'Hoàn tác', '元に戻す', '撤销', '撤銷'),
          onAction: () => putBack(list, place, order),
        });
      })
      .catch((e: Error) => {
        back(place.slug);
        Alert.alert(
          t('Could not remove the place', 'Không gỡ được địa điểm', '場所を外せませんでした', '无法移除该地点', '無法移除該地點'),
          e.message,
        );
      });
  }, [col, owned, lang, note, reload, say, putBack, t]);

  return { edits, live, remove };
}
