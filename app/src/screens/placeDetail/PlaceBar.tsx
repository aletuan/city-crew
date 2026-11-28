// The bookmark over a place's photograph: the bar's one tool.
//
// The bar itself is `person/Bar`'s `CoverBar` since 29 Nov 2026, when the
// place's photograph went to the screen's edges and under the clock as a
// person's cover does: the way back in a disc of glass, and the place's
// name once the photograph has gone under the bar. Until then this file
// was the whole bar, on the page's paper — back, the name centred, the
// bookmark — over a photograph that was a card inside the margins.
//
// Whether the place is saved is read here, where the bookmark draws it;
// the tour's anchor stays the screen's, because the screen registers it
// before the place has loaded and this is drawn only after.
//
// The same control as the bookmark on the card that got you here — same
// glyph, same sheet, same rows underneath, and now the same place: the
// photograph's top right corner (owner, 29 Nov 2026).
import type React from 'react';
import { useContext } from 'react';
import { Animated, StyleSheet, type View } from 'react-native';
import { BarInk, PressableScale } from '../../components/ui';
import { Glyph, ICON } from '../../components/ui/glyph';
import { useI18n } from '../../lib/i18n';
import { useIsSaved } from '../../lib/save';
import { colors } from '../../theme';

export function PlaceSave({ slug, onSave, saveAnchor, glass }: {
  slug: string;
  onSave: () => void;
  saveAnchor: React.Ref<React.ComponentRef<typeof View>>;
  /** The disc's fade as the photograph leaves the bar (`usePastCover`). */
  glass: Animated.AnimatedInterpolation<number>;
}) {
  const { t } = useI18n();
  const saved = useIsSaved(slug);
  // The photograph's light ink while the bar is over it, whichever the
  // state: there the fill says "saved", as it does on a card's
  // bookmark. On the page's ground the accent says it too.
  const onPhotoInk = useContext(BarInk);
  return (
    <Animated.View style={s.box}>
      <Animated.View style={[s.disc, { opacity: glass }]} pointerEvents="none" testID="detail-save-glass" />
      <PressableScale
        anchorRef={saveAnchor}
        onPress={() => onSave()} scaleTo={0.9} haptic="selection"
        contentStyle={s.control}
        accessibilityRole="button"
        accessibilityState={{ selected: saved }}
        // Two ids for the two states, so a smoke flow can wait on the
        // save having landed without reading a trilingual label.
        testID={saved ? 'detail-saved' : 'detail-save'}
        accessibilityLabel={saved
          ? t('Saved — change collections', 'Đã lưu — đổi bộ sưu tập', '保存済み — コレクションを変更', '已保存 — 更改合集', '已儲存 — 更改合集')
          : t('Save to a collection', 'Lưu vào bộ sưu tập', 'コレクションに保存', '保存到合集', '儲存到合集')}
      >
        <Glyph
          name={saved ? 'bookmark' : 'bookmark-outline'}
          size={ICON.nav}
          color={onPhotoInk ?? (saved ? colors.accent : colors.text)}
        />
      </PressableScale>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  // The way back's box, mirrored: the control's 44 less 4 a side is the
  // disc, and the disc's edge is 4 inside the page's margin.
  box: { marginRight: -4 },
  control: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  disc: { position: 'absolute', left: 4, top: 4, width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(0,0,0,0.42)' },
});
