'use client';

import { getDictionary, numberFormatter, type Lang } from '../i18n';
import { rankDistricts, type DistrictId } from '../lib/calc';
import { districtLocations } from '../lib/locations';
import { placeMapLabels, type MapPoint } from './map-label-layout';

export type MapProps = { selected: DistrictId; onSelect: (id: DistrictId) => void; lang: Lang };
export const markers = rankDistricts([]).map(item => ({ ...item, ...districtLocations[item.districtId] }));
export const tileUrl = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

interface MarkerLayerProps extends MapProps {
  width: number;
  height: number;
  project: (coordinates: readonly [number, number]) => MapPoint;
}

export function MarkerLayer({ selected, onSelect, lang, width, height, project }: MarkerLayerProps) {
  const d = getDictionary(lang);
  const decimal = numberFormatter(lang);
  const pins = markers.map(marker => ({ id: marker.districtId, marker, ...project(marker.coordinates) }));
  const labels = placeMapLabels(pins, selected, width, height);
  return <div className="qt-marker-layer">
    <svg className="qt-leaders" width={width} height={height} aria-hidden="true">
      {pins.map(pin => {
        const box = labels.get(pin.id);
        if (!box) return null;
        return <line key={pin.id} className={pin.id === selected ? 'qt-selected-leader' : undefined}
          x1={pin.x} y1={pin.y} x2={Math.max(box.x, Math.min(pin.x, box.x + box.width))}
          y2={Math.max(box.y, Math.min(pin.y, box.y + box.height))} />;
      })}
    </svg>
    {pins.map(({ id, marker, x, y }) => {
      if (x < 0 || y < 0 || x > width || y > height) return null;
      const label = labels.get(id);
      const name = d.districts[id];
      const value = decimal.format(marker.maxLoad) + d.common.percent;
      const risk = d.risks[marker.risk];
      return <div key={id} className={'qt-marker-anchor' + (id === selected ? ' qt-active' : '')} style={{ left: x, top: y }}>
        <button type="button" className={'qt-marker qt-' + marker.risk} title={name}
          aria-label={name + ', ' + d.map.legend + ' ' + value + ', ' + risk}
          aria-pressed={id === selected} onClick={() => onSelect(id)}>
          <span className="qt-halo"><i /></span>
          {label && <span className="qt-label" aria-hidden="true" style={{
            left: label.x - x + 22, top: label.y - y + 22, width: label.width, height: label.height,
          }}>
            <b>{name}</b><span>{!label.compact && value + ' · '}{risk}</span>
          </span>}
        </button>
      </div>;
    })}
  </div>;
}

export function MapControls({ lang, zoom, reset }: { lang: Lang; zoom: (delta: number) => void; reset: () => void }) {
  const d = getDictionary(lang).map;
  return <div className="qt-controls" onPointerDown={e=>e.stopPropagation()} onDoubleClick={e=>e.stopPropagation()}>
    <div className="qt-zoom-controls">
      <button type="button" title={d.zoomIn} aria-label={d.zoomIn} onClick={()=>zoom(1)}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
      </button>
      <button type="button" title={d.zoomOut} aria-label={d.zoomOut} onClick={()=>zoom(-1)}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/></svg>
      </button>
    </div>
    <button type="button" title={d.reset} aria-label={d.reset} onClick={reset}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4H4v4m12-4h4v4M4 16v4h4m12-4v4h-4"/><circle cx="12" cy="12" r="3"/></svg>
    </button>
  </div>;
}

export function Attribution({ lang }: { lang: Lang }) {
  const d = getDictionary(lang);
  return <>
    <details className="qt-sources" onPointerDown={e=>e.stopPropagation()}>
      <summary title={d.map.pointsInfo} aria-label={d.map.pointsInfo}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v1"/></svg>
      </summary>
      <div><strong>{d.map.pointsInfo}</strong><p>{d.map.pointsNote}</p>
        <ul>{markers.map(marker=><li key={marker.districtId}><a href={marker.source} target="_blank" rel="noreferrer">{d.districts[marker.districtId]}</a></li>)}</ul>
      </div>
    </details>
    <a className="qt-attribution" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
      {d.map.attribution} © OpenStreetMap
    </a>
  </>;
}
