import type { DistrictId } from '../lib/calc';
import { riskLevel } from '../lib/calc';
import type { JunctionState } from '../lib/junctions';
import type { UtilityLayer, UtilitySegment } from '../lib/network-layers';
import type { MapPoint } from './map-label-layout';

type Project = (coordinates: readonly [number, number]) => MapPoint;

/** Buttons in the marker layer provide the keyboard and screen-reader hit targets. */
export function UtilityRoutes({ segments, layer, stage, selected, project, onSelect }: {
  segments: UtilitySegment[];
  layer: UtilityLayer;
  stage: 'current' | 'planned';
  selected: DistrictId;
  project: Project;
  onSelect: (id: DistrictId) => void;
}) {
  return <g className={'qt-routes qt-routes-' + layer}>
    {segments.map(segment => {
      const points = segment.path.map(project);
      const path = points.map((p, i) => (i === 0 ? 'M' : 'L') + p.x + ' ' + p.y).join(' ');
      const isSelected = segment.districtId === selected;
      const utilization = stage === 'planned' ? segment.after : segment.before;
      const thickness = 3 + Math.log2(segment.served.length);
      return <g key={segment.id} data-segment={segment.id} data-utilization={utilization}
        className={'qt-segment qt-' + riskLevel(utilization) + (isSelected ? ' qt-selected-segment' : '')}>
        <path d={path} className="qt-route-casing" strokeWidth={thickness + (isSelected ? 5 : 2.5)} />
        <path d={path} className="qt-route-line" strokeWidth={thickness} />
        {/* Moving dashes show flow from the source; the CSS speeds them up as the branch load rises. */}
        {layer === 'water'
          ? <path d={path} className="qt-route-flow" strokeWidth={Math.max(1.3, thickness * 0.45)} />
          : <path d={path} className="qt-route-dash" strokeWidth={1.3} />}
        <path d={path} data-map-hit={segment.districtId} className="qt-route-hit" strokeWidth={16}
          onClick={event => {event.stopPropagation(); onSelect(segment.districtId);}} />
      </g>;
    })}
  </g>;
}

export function UtilitySymbol({ layer }: {layer: UtilityLayer}) {
  return <svg className={'qt-utility-symbol qt-utility-' + layer} viewBox="0 0 32 32" aria-hidden="true">
    {layer === 'water'
      ? <><circle cx="16" cy="16" r="10" /><path d="m10 13 6 3-6 3zm12 0-6 3 6 3z" /></>
      : <><rect x="7" y="7" width="18" height="18" rx="3" /><path d="m17.5 9-6 8h4l-1 6 6-9h-4z" /></>}
  </svg>;
}

export function JunctionSymbol({ state }: { state: JunctionState }) {
  const mainIsGreen = state.phase === 'main';
  // Each short mark represents one waiting vehicle, up to four per approach.
  // The numeric label gives the entire queue when it outgrows the glyph.
  const marks = (queue: number) => Array.from({length: Math.min(4, Math.round(queue))}, (_, i) => i);
  return <svg className="qt-junction-icon" viewBox="0 0 44 44" aria-hidden="true"
    data-phase={state.phase} data-main-queue={state.main.queue} data-side-queue={state.side.queue}>
    <path className="qt-road-outline" d="M2 22H42M22 2V42" />
    <path className="qt-road" d="M2 22H42M22 2V42" />
    <path className={'qt-signal ' + (mainIsGreen ? 'qt-open' : 'qt-stop')} d="M16 19v6" />
    <path className={'qt-signal ' + (mainIsGreen ? 'qt-stop' : 'qt-open')} d="M19 28h6" />
    {marks(state.main.queue).map(i => <rect key={'m' + i} className="qt-vehicle" x={11 - i * 3} y="20.4" width="2" height="3.2" rx=".5" />)}
    {marks(state.side.queue).map(i => <rect key={'s' + i} className="qt-vehicle" x="20.4" y={30 + i * 3} width="3.2" height="2" rx=".5" />)}
    <path className="qt-phase-arrow" d={mainIsGreen ? 'M18 22h9m-3-3 3 3-3 3' : 'M22 26v-9m-3 3 3-3 3 3'} />
  </svg>;
}
