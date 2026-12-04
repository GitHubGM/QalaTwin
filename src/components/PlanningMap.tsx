'use client';

import dynamic from 'next/dynamic';
import { useEffect, useMemo, useState } from 'react';
import { getDictionary, type Lang } from '../i18n';
import { calculate, districtIds, getDistrict, networks, projectDistrict, type DistrictId } from '../lib/calc';
import { defaultTrafficSettings, simulationDuration } from '../lib/junctions';
import type { MapMode, MapScenarioProps, Stage } from '../lib/map-scenario';
import type { PlansByDistrict } from '../lib/network-layers';
import { Icon } from './Icons';
import { LayerControls, LayerInspector } from './LayerControls';
import MapTimeline, { timelineYears } from './MapTimeline';
import type { MapProps } from './MapShared';
import { RiskLabel } from './ScenarioResults';

const CityMap = dynamic<MapProps>(() => import('./CityMap'), { ssr: false });
const CityView3D = dynamic<MapProps & { onExit?: () => void; dark?: boolean }>(() => import('./CityView3D'), { ssr: false });
const riskLevels = ['normal', 'high', 'critical'] as const;

interface Props {
  lang: Lang;
  theme: 'light' | 'dark';
  selected: DistrictId;
  onSelect: (id: DistrictId) => void;
  plans: PlansByDistrict;
  mode: MapMode;
  stage: Stage;
  expanded: boolean;
  onModeChange: (mode: MapMode) => void;
  onStageChange: (stage: Stage) => void;
  onExpand: () => void;
}

export default function PlanningMap({
  lang, theme, selected, onSelect, plans, mode, stage, expanded, onModeChange, onStageChange, onExpand,
}: Props) {
  const d = getDictionary(lang);
  const [trafficSettings, setTrafficSettings] = useState(defaultTrafficSettings);
  const [elapsed, setElapsed] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [year, setYear] = useState(0);
  const [timelinePlaying, setTimelinePlaying] = useState(false);
  const [planToggle, setPlanToggle] = useState(true);
  const [baseYear] = useState(() => new Date().getFullYear());
  const [view3d, setView3d] = useState(false);
  const running = mode === 'traffic' && playing && elapsed < simulationDuration;

  useEffect(() => {
    if (mode !== 'traffic') setPlaying(false);
    if (mode !== 'overview') setTimelinePlaying(false);
  }, [mode]);
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setElapsed(t => Math.min(simulationDuration, t + 1)), 200);
    return () => window.clearInterval(id);
  }, [running]);

  function togglePlay() {
    if (elapsed >= simulationDuration) {
      setElapsed(0);
      setPlaying(true);
    } else {
      setPlaying(value => !value);
    }
  }

  const overview = mode === 'overview';
  const hasPlans = Object.values(plans).some(objects => objects?.length);
  const includePlans = overview && hasPlans && planToggle;
  const criticalCount = useMemo(() => districtIds.filter(id => {
    const loads = calculate(projectDistrict(getDistrict(id), year), includePlans ? plans[id] ?? [] : []);
    return networks.some(network => loads[network].risk === 'critical');
  }).length, [year, includePlans, plans]);
  useEffect(() => {
    if (!timelinePlaying) return;
    if (year >= timelineYears) { setTimelinePlaying(false); return; }
    const step = window.setTimeout(() => setYear(value => Math.min(timelineYears, value + 1)), 650);
    return () => window.clearTimeout(step);
  }, [timelinePlaying, year]);
  function toggleTimeline() {
    if (!timelinePlaying && year >= timelineYears) setYear(0);
    setTimelinePlaying(value => !value);
  }

  const scenario: MapScenarioProps = {
    mode, plans, stage: overview ? 'current' : stage, trafficSettings, elapsed,
    year: overview ? year : 0, includePlans,
  };
  return (
    <section className="qt-panel map-panel" aria-labelledby="map-heading" id="planning-map">
      <header className="map-heading">
        <div className="panel-line"><span className="square-icon"><Icon name="map" size={20}/></span>
          <h2 id="map-heading" tabIndex={-1}>{overview ? (includePlans ? d.timeline.headingWithPlan : d.map.heading) : d.layers.heading}</h2>
        </div>
        <div className="map-heading-actions">
          <span className="map-location"><Icon name="pin" size={15}/>{d.page.city}</span>
          <button type="button" className="qt-secondary map-3d" aria-pressed={view3d}
            onClick={() => setView3d(value => !value)} title={view3d ? d.view3d.back : d.view3d.open}>
            <Icon name={view3d ? 'map' : 'cube'} size={16}/>{view3d ? '2D' : '3D'}
          </button>
          <button type="button" className="qt-secondary map-expand" onClick={onExpand} aria-pressed={expanded}
            title={expanded ? d.layers.collapse : d.layers.expand} aria-label={expanded ? d.layers.collapse : d.layers.expand}>
            <Icon name={expanded ? 'shrink' : 'expand'} size={17}/>
          </button>
        </div>
      </header>
      <LayerControls lang={lang} mode={mode} onModeChange={onModeChange}/>
      {mode !== 'overview' && (
        <p className="map-layer-guide">{mode === 'traffic' ? d.layers.trafficStageHint : d.layers.stageHint}</p>
      )}
      <div className="map-viewport" aria-label={d.map.map}>
        <div className="map-pending" aria-hidden="true"><Icon name="map"/>{d.map.loading}</div>
        {view3d
          ? <CityView3D key={theme} dark={theme === 'dark'} {...scenario} selected={selected} lang={lang} onSelect={onSelect} onExit={() => setView3d(false)}/>
          : <CityMap {...scenario} selected={selected} lang={lang} onSelect={onSelect}/>}
        {overview && (year > 0 || timelinePlaying) && <div className="map-year-badge" aria-hidden="true">
          <b>{baseYear + year}</b>
          <span className={criticalCount ? 'has-critical' : undefined}>
            {d.timeline.critical.replace('{n}', String(criticalCount)).replace('{total}', String(districtIds.length))}
          </span>
        </div>}
      </div>
      {overview ? (<>
        <MapTimeline lang={lang} baseYear={baseYear} year={year} playing={timelinePlaying}
          criticalCount={criticalCount} total={districtIds.length} hasPlans={hasPlans} includePlans={includePlans}
          onYear={value => { setTimelinePlaying(false); setYear(value); }} onTogglePlay={toggleTimeline}
          onIncludePlans={setPlanToggle}/>
        <div className="map-legend"><span>{d.map.legend}</span><div>
          {riskLevels.map(risk => <RiskLabel key={risk} d={d} risk={risk}/>)}
        </div></div>
      </>) : (
        <LayerInspector {...scenario} lang={lang} selected={selected} onStageChange={onStageChange}
          playing={running} onTrafficSettingsChange={setTrafficSettings} onTogglePlay={togglePlay}
          onStep={() => { setPlaying(false); setElapsed(t => Math.min(simulationDuration, t + 5)); }}
          onReset={() => { setPlaying(false); setElapsed(0); }}/>
      )}
    </section>
  );
}
