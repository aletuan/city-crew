// The way to a place from wherever the reader is.
//
// What "Directions" opens on this page, in each of the places it is
// offered: in the pill of actions, on the page and in the bar, and on
// the map. A route,
// not the place's pin, and driving — `InfoCard` has why, from the day the
// owner tapped it on the pavement (12 Oct 2026). Null for a place with
// nowhere to route to.
import type { Place } from '../../lib/data';
import { useI18n } from '../../lib/i18n';
import { mapsRouteUrl } from '../../lib/maps';
import { openLink } from './InfoCard';

export function usePlaceRoute(place: Place): (() => void) | null {
  const { t } = useI18n();
  const url = mapsRouteUrl([place], 'driving')?.url ?? null;
  if (!url) return null;
  return () => openLink(url, t('Could not open Maps', 'Không mở được bản đồ', 'マップを開けませんでした', '无法打开地图', '無法開啟地圖'));
}
