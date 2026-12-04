export type MapPoint = { x: number; y: number };
type Rect = MapPoint & { width: number; height: number };
type MapLabel = Rect & { compact: boolean };
export type MapPin = MapPoint & { id: string };

export const compactMapWidth = 500;
export const sideLabelPadding = 89;

const gap = 3;
const margin = 5;
const labelHeight = 38;

function overlaps(a: Rect, b: Rect) {
  return a.x < b.x + b.width + gap && b.x < a.x + a.width + gap
    && a.y < b.y + b.height + gap && b.y < a.y + a.height + gap;
}

// Two narrow side columns leave the geographic pins visible at city-wide zoom.
// Inside each column, preserve north-to-south order to keep leaders readable.
function mobileLabels(pins: MapPin[], width: number, height: number) {
  const card = { width: 78, height: 31, compact: true };
  const top = 52;
  const bottom = height - 30;
  const step = card.height + 4;
  const rows = Math.ceil(pins.length / 2);
  if (rows * step - 4 > bottom - top) return;
  const sorted = [...pins].sort((a, b) => a.x - b.x);
  const columns = [sorted.slice(0, rows), sorted.slice(rows)];
  const placements = new Map<string, MapLabel>();
  columns.forEach((column, side) => {
    column.sort((a, b) => a.y - b.y);
    let next = top;
    column.forEach((pin, index) => {
      const last = bottom - card.height - (column.length - 1 - index) * step;
      const y = Math.min(last, Math.max(next, pin.y - card.height / 2));
      placements.set(pin.id, { x: side ? width - margin - card.width : margin, y, ...card });
      next = y + step;
    });
  });
  return placements;
}

/**
 * Place cards in screen space while leaving their geographic pins in place.
 * Nearby pins and the map controls are obstacles. Place the selected card first
 * and reveal more cards as the user zooms into a particularly dense cluster.
 */
export function placeMapLabels(pins: MapPin[], selected: string, width: number, height: number) {
  const placements = new Map<string, MapLabel>();
  const visible = pins.filter(pin => pin.x >= 0 && pin.x <= width && pin.y >= 0 && pin.y <= height);
  if (width >= 260 && width < compactMapWidth && visible.length >= 7) {
    const columns = mobileLabels(visible, width, height);
    if (columns) return columns;
  }
  const labelWidth = width <= 540 ? 96 : 106;
  if (width < labelWidth + 2 * margin || height < labelHeight + 2 * margin) return placements;
  const card = { width: labelWidth, height: labelHeight, compact: false };
  const obstacles: Rect[] = [
    { x: 0, y: 0, width: width < compactMapWidth ? 131 : 54, height: width < compactMapWidth ? 52 : 131 }, // zoom and fit
    { x: width - 54, y: 0, width: 54, height: 54 }, // source information
    { x: 0, y: height - 29, width, height: 29 }, // status and attribution
  ];
  for (const pin of visible) {
    obstacles.push({ x: pin.x - 10, y: pin.y - 10, width: 20, height: 20 });
  }
  const inPriorityOrder = [...visible].sort((a, b) => Number(b.id === selected) - Number(a.id === selected));
  for (const pin of inPriorityOrder) {
    let best: MapLabel | undefined;
    let bestCost = Infinity;
    function consider(x: number, y: number) {
      const box = {
        x: Math.max(margin, Math.min(x, width - labelWidth - margin)),
        y: Math.max(margin, Math.min(y, height - labelHeight - margin)),
        ...card,
      };
      const dx = pin.x - box.x - labelWidth / 2;
      const dy = pin.y - box.y - labelHeight / 2;
      const cost = dx * dx + dy * dy;
      if (cost < bestCost && !obstacles.some(other => overlaps(box, other))) {
        bestCost = cost;
        best = box;
      }
    }

    // Try immediately above, below or beside the pin before using a leader.
    const left = pin.x - labelWidth / 2;
    const top = pin.y - labelHeight / 2;
    consider(left, pin.y - labelHeight - 15);
    consider(left, pin.y + 15);
    consider(pin.x + 15, top);
    consider(pin.x - labelWidth - 15, top);
    if (!best) {
      for (let y = margin; y <= height - labelHeight - margin; y += 6) {
        for (let x = margin; x <= width - labelWidth - margin; x += 6) consider(x, y);
      }
    }
    if (best) {
      placements.set(pin.id, best);
      obstacles.push(best);
    }
  }
  return placements;
}
