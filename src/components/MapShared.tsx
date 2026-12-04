'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { getDictionary, numberFormatter, type Lang } from '../i18n';
import { calculate, getDistrict, networks, projectDistrict, rankDistricts, riskLevel, type DistrictId, type Risk } from '../lib/calc';
import { simulateJunction, type JunctionState } from '../lib/junctions';
import type { MapScenarioProps } from '../lib/map-scenario';
import { utilitySegments } from '../lib/network-layers';
import { districtLocations } from '../lib/locations';
import { placeMapLabels, type MapPoint } from './map-label-layout';
import { JunctionSymbol, UtilityRoutes, UtilitySymbol } from './NetworkMapSymbols';

export interface MapProps extends MapScenarioProps {
  selected: DistrictId;
  onSelect: (id: DistrictId) => void;
  lang: Lang;
}
export const markers = rankDistricts([]).map(item => ({ ...item, ...districtLocations[item.districtId] }));
export const tileUrl = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

interface MarkerLayerProps extends MapProps {
  width: number;
  height: number;
  project: (coordinates: readonly [number, number]) => MapPoint;
}

type Feature = {
  id: DistrictId;
  risk: Risk;
  compact: string;
  detail: string;
  accessible: string;
  junction?: JunctionState;
};

/**
 * Marks a district for a one-off ripple when its risk level or its number of planned objects changes,
 * for example when the timeline crosses a threshold or a plan is added or moved.
 * Switching layer or stage only records the new state, so the whole map does not flash.
 */
function useChangeRipples(features: Feature[], plans: MapScenarioProps['plans'], context: string) {
  const previous = useRef<{ context: string; signatures: Map<DistrictId, string> }>({ context, signatures: new Map() });
  const [flashes, setFlashes] = useState<Map<DistrictId, number>>(() => new Map());
  useEffect(() => {
    const signatures = new Map(features.map(f => [f.id, f.risk + '|' + (plans[f.id]?.length ?? 0)] as const));
    const last = previous.current;
    previous.current = { context, signatures };
    if (last.context !== context || context.startsWith('traffic')) return;
    const changed = [...signatures].filter(([id, signature]) => {
      const before = last.signatures.get(id);
      return before !== undefined && before !== signature;
    });
    if (!changed.length) return;
    const stamp = Date.now();
    setFlashes(old => {
      const next = new Map(old);
      for (const [id] of changed) next.set(id, stamp);
      return next;
    });
  }, [features, plans, context]);
  return flashes;
}

export function MarkerLayer({ selected, onSelect, lang, width, height, project, mode, stage, plans, trafficSettings, elapsed, year = 0, includePlans = false }: MarkerLayerProps) {
  const d = getDictionary(lang);
  const utility = mode === 'water' || mode === 'electricity' ? mode : undefined;
  // The overview timeline can add planned objects and synthetic growth to the current map.
  const withPlans = stage === 'planned' || (mode === 'overview' && includePlans);
  const stageLabel = d.layers.stage[withPlans ? 'planned' : stage];
  const segments = useMemo(() => utility ? utilitySegments(utility, plans) : [], [utility, plans]);
  const features = useMemo<Feature[]>(() => {
    const decimal = numberFormatter(lang);
    const integer = numberFormatter(lang, 0);
    function loadFeature(id: DistrictId, load: number, label: string): Feature {
      const risk = riskLevel(load);
      const value = decimal.format(load) + d.common.percent;
      return {
        id, risk, compact: utility ? value : d.risks[risk], detail: value + ' · ' + d.risks[risk],
        accessible: [d.districts[id], label, stageLabel, value, d.risks[risk]].join(', '),
      };
    }
    if (utility) return segments.map(segment => loadFeature(segment.districtId,
      stage === 'planned' ? segment.after : segment.before,
      utility === 'water' ? d.layers.waterPipe : d.layers.powerFeeder));
    return markers.map(marker => {
      const id = marker.districtId;
      const district = getDistrict(id);
      const objects = withPlans ? plans[id] ?? [] : [];
      if (mode === 'traffic') {
        const junction = simulateJunction(district, objects, trafficSettings, elapsed);
        const queue = d.layers.queue + ' ' + integer.format(junction.queue);
        return {
          id, risk: junction.risk, junction, detail: queue, compact: queue,
          accessible: [d.districts[id], d.layers.junction, stageLabel, queue,
            junction.phase === 'main' ? d.layers.mainGreen : d.layers.crossGreen, d.risks[junction.risk]].join(', '),
        };
      }
      const loads = calculate(projectDistrict(district, mode === 'overview' ? year : 0), objects);
      return loadFeature(id, Math.max(...networks.map(n => loads[n].after)), d.layers.utilization);
    });
  }, [d, lang, stage, mode, plans, segments, trafficSettings, elapsed, utility, withPlans, stageLabel, year]);
  const flashes = useChangeRipples(features, plans, mode + ':' + stage + ':' + withPlans);
  const byId = new Map(features.map(feature => [feature.id, feature]));
  const pins = useMemo(() => markers.map(marker => ({
    id: marker.districtId, ...project(marker.coordinates),
  })), [project]);
  const labels = useMemo(() => placeMapLabels(pins, selected, width, height), [pins, selected, width, height]);
  return <div className="qt-marker-layer" data-map-mode={mode} data-stage={stage}>
    <svg className="qt-leaders" width={width} height={height} aria-hidden="true">
      {utility && <UtilityRoutes segments={segments} layer={utility} stage={stage}
        selected={selected} project={project} onSelect={onSelect} />}
      {pins.map(pin => {
        const box = labels.get(pin.id);
        if (!box) return null;
        return <line key={pin.id} className={pin.id === selected ? 'qt-selected-leader' : undefined}
          x1={pin.x} y1={pin.y} x2={Math.max(box.x, Math.min(pin.x, box.x + box.width))}
          y2={Math.max(box.y, Math.min(pin.y, box.y + box.height))} />;
      })}
    </svg>
    {pins.map(({ id, x, y }) => {
      if (x < 0 || y < 0 || x > width || y > height) return null;
      const feature = byId.get(id);
      if (!feature) return null;
      const { risk, junction, compact, detail, accessible } = feature;
      const label = labels.get(id);
      const name = d.districts[id];
      return <div key={id} className={'qt-marker-anchor' + (id === selected ? ' qt-active' : '')} style={{ left: x, top: y }}>
        <button type="button" className={'qt-marker qt-' + risk} title={name} data-district={id}
          aria-label={accessible}
          aria-pressed={id === selected} onClick={() => onSelect(id)}>
          {flashes.has(id) && <span key={flashes.get(id)} className="qt-ripple" aria-hidden="true"/>}
          {junction ? <JunctionSymbol state={junction}/> : utility
            ? <UtilitySymbol layer={utility}/> : <span className="qt-halo"><i /></span>}
          {label && <span className="qt-label" aria-hidden="true" style={{
            left: label.x - x + 22, top: label.y - y + 22, width: label.width, height: label.height,
          }}>
            <b>{name}</b><span>{label.compact ? compact : detail}</span>
          </span>}
        </button>
      </div>;
    })}
  </div>;
}

export function MapControls({ lang, zoom, reset, rotate }: {
  lang: Lang; zoom: (delta: number) => void; reset: () => void; rotate?: () => void;
}) {
  const d = getDictionary(lang).map;
  const rotateLabel = getDictionary(lang).view3d.rotate;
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
    {rotate && <button type="button" title={rotateLabel} aria-label={rotateLabel} onClick={rotate}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v5h-5"/></svg>
    </button>}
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
