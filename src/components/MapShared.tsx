'use client';

import { getDictionary, numberFormatter, type Lang } from '../i18n';
import { rankDistricts, type DistrictId } from '../lib/calc';
import { districtLocations } from '../lib/locations';

export type MapProps = { selected: DistrictId; onSelect: (id: DistrictId) => void; lang: Lang };
export const markers = rankDistricts([]).map(item => ({ ...item, ...districtLocations[item.districtId] }));
export const markerColors = { normal: '#258064', high: '#b47805', critical: '#bf453b' };
export const tileUrl = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export type MarkerData = typeof markers[number];

export function DistrictLabel({ marker, lang }: { marker: MarkerData; lang: Lang }) {
  const d = getDictionary(lang);
  return <span className="qt-label">
    <b>{d.districts[marker.districtId]}</b>
    <span><i className={'qt-risk-dot qt-' + marker.risk} />{numberFormatter(lang).format(marker.maxLoad)}% · {d.risks[marker.risk]}</span>
  </span>;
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
