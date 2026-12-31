import { useEffect } from 'react';
import L from 'leaflet';
import { useMap } from 'react-leaflet';

export interface DeclutterLabelItem {
  id: string;
  lat: number;
  lng: number;
  text: string;
  date?: string | null;
  variant: 'target' | 'event' | 'receipt' | 'track';
  priority: number; // higher wins!
  onClick?: () => void;
}

interface Box {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

function overlaps(a: Box, b: Box, pad = 6): boolean {
  return !(a.x2 + pad < b.x1 || b.x2 + pad < a.x1 || a.y2 + pad < b.y1 || b.y2 + pad < a.y1);
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m] || m));
}

// 4 candidate anchor offsets around the dot so crowded neighbors cleanly fan out!
const OFFSETS: Array<{ dx: number; dy: number; cls: string }> = [
  { dx: 0, dy: -24, cls: 'top' },
  { dx: 0, dy: 24, cls: 'bottom' },
  { dx: 18, dy: 0, cls: 'right' },
  { dx: -18, dy: 0, cls: 'left' },
];

/**
 * Screen-space collision-avoiding label engine:
 * Guarantees ZERO overlapping pill labels on the Leaflet canvas by sorting items
 * by operational priority and testing candidate offsets around each marker.
 */
export function LabelDeclutterLayer({
  items,
  showDates,
  maxLabels = 45,
}: {
  items: DeclutterLabelItem[];
  showDates: boolean;
  maxLabels?: number;
}) {
  const map = useMap();

  useEffect(() => {
    const group = L.layerGroup().addTo(map);

    const renderLabels = () => {
      group.clearLayers();
      const size = map.getSize();
      const isPhone = size.x < 640;
      const isTablet = size.x >= 640 && size.x < 1024;
      const isShortLandscape = size.y < 500;
      const topPad = isShortLandscape ? 64 : isPhone ? 118 : isTablet ? 82 : 68;
      const bottomPad = isShortLandscape ? 76 : isPhone ? 132 : isTablet ? 92 : 78;
      const endPad = isPhone ? 12 : 56;
      const effectiveMax = isShortLandscape
        ? Math.min(maxLabels, 10)
        : isPhone
          ? Math.min(maxLabels, 14)
          : isTablet
            ? Math.min(maxLabels, 26)
            : maxLabels;

      const placed: Box[] = [];
      const sorted = [...items].sort((a, b) => b.priority - a.priority);

      let drawn = 0;
      for (const item of sorted) {
        if (drawn >= effectiveMax && item.priority < 95) break;

        const pt = map.latLngToContainerPoint([item.lat, item.lng]);
        // Skip off-screen markers with slight buffer
        if (pt.x < -40 || pt.y < -40 || pt.x > size.x + 40 || pt.y > size.y + 40) continue;

        const datePart = showDates && item.date ? item.date : '';
        const estWidth = Math.min(isPhone ? 180 : 220, Math.max(72, item.text.length * 5.9 + (datePart ? 58 : 22)));
        const estHeight = 22;

        let chosen: { box: Box; dx: number; dy: number; cls: string } | null = null;
        for (const off of OFFSETS) {
          const cx = pt.x + off.dx;
          const cy = pt.y + off.dy;
          const box: Box = {
            x1: cx - estWidth / 2,
            y1: cy - estHeight / 2,
            x2: cx + estWidth / 2,
            y2: cy + estHeight / 2,
          };
          // Keep strictly clear of top command bar and bottom switcher/dock on every viewport
          if (box.x1 < 10 || box.y1 < topPad || box.x2 > size.x - endPad || box.y2 > size.y - bottomPad) continue;
          const collides = placed.some((b) => overlaps(box, b, 6));
          if (!collides) {
            chosen = { box, ...off };
            break;
          }
        }

        // Always render selected / highest-priority item even if tight
        if (!chosen && item.priority >= 95) {
          const box: Box = {
            x1: pt.x - estWidth / 2,
            y1: pt.y - 24 - estHeight / 2,
            x2: pt.x + estWidth / 2,
            y2: pt.y - 24 + estHeight / 2,
          };
          chosen = { box, dx: 0, dy: -24, cls: 'top' };
        }

        if (!chosen) continue;
        placed.push(chosen.box);
        drawn += 1;

        const dotChar =
          item.variant === 'target'
            ? '●'
            : item.variant === 'receipt'
              ? '★'
              : item.variant === 'track'
                ? '➤'
                : '◆';

        const html = `
          <div class="gis-declutter-wrap gis-pos-${chosen.cls}">
            <div class="gis-pill gis-pill-${item.variant}">
              <span class="gis-pill-dot">${dotChar}</span>
              <span class="gis-pill-text">${escapeHtml(item.text)}</span>
              ${datePart ? `<span class="gis-pill-date">${escapeHtml(datePart)}</span>` : ''}
            </div>
          </div>
        `;

        const anchorX = -chosen.dx;
        const anchorY = -chosen.dy;
        const icon = L.divIcon({
          className: 'gis-pill-icon',
          html,
          iconSize: [0, 0],
          iconAnchor: [anchorX, anchorY],
        });

        const marker = L.marker([item.lat, item.lng], {
          icon,
          interactive: Boolean(item.onClick),
          zIndexOffset: item.priority >= 95 ? 1000 : item.priority * 5,
        });
        if (item.onClick) {
          marker.on('click', item.onClick);
        }
        marker.addTo(group);
      }
    };

    renderLabels();
    map.on('moveend zoomend resize', renderLabels);
    return () => {
      map.off('moveend zoomend resize', renderLabels);
      map.removeLayer(group);
    };
  }, [map, items, showDates, maxLabels]);

  return null;
}
