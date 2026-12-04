'use client';

import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import { getDictionary, type Lang } from '../i18n';
import type { DistrictId } from '../lib/calc';
import { defaultTrafficSettings, simulationDuration } from '../lib/junctions';
import type { MapMode, MapScenarioProps, Stage } from '../lib/map-scenario';
import type { PlansByDistrict } from '../lib/network-layers';
import { Icon } from './Icons';
import { LayerControls, LayerInspector } from './LayerControls';
import type { MapProps } from './MapShared';
import { RiskLabel } from './ScenarioResults';

const CityMap = dynamic<MapProps>(() => import('./CityMap'), { ssr: false });
const riskLevels = ['normal', 'high', 'critical'] as const;

interface Props {
  lang: Lang;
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
  lang, selected, onSelect, plans, mode, stage, expanded, onModeChange, onStageChange, onExpand,
}: Props) {
  const d = getDictionary(lang);
  const [trafficSettings, setTrafficSettings] = useState(defaultTrafficSettings);
  const [elapsed, setElapsed] = useState(0);
  const [playing, setPlaying] = useState(false);
  const running = mode === 'traffic' && playing && elapsed < simulationDuration;

  useEffect(() => {
    if (mode !== 'traffic') setPlaying(false);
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

  const scenario: MapScenarioProps = { mode, plans, stage: mode === 'overview' ? 'current' : stage, trafficSettings, elapsed };
  return (
    <section className="qt-panel map-panel" aria-labelledby="map-heading" id="planning-map">
      <header className="map-heading">
        <div className="panel-line"><span className="square-icon"><Icon name="map" size={20}/></span>
          <h2 id="map-heading" tabIndex={-1}>{mode === 'overview' ? d.map.heading : d.layers.heading}</h2>
        </div>
        <div className="map-heading-actions">
          <span className="map-location"><Icon name="pin" size={15}/>{d.page.city}</span>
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
        <CityMap {...scenario} selected={selected} lang={lang} onSelect={onSelect}/>
      </div>
      {mode === 'overview' ? (
        <div className="map-legend"><span>{d.map.legend}</span><div>
          {riskLevels.map(risk => <RiskLabel key={risk} d={d} risk={risk}/>)}
        </div></div>
      ) : (
        <LayerInspector {...scenario} lang={lang} selected={selected} onStageChange={onStageChange}
          playing={running} onTrafficSettingsChange={setTrafficSettings} onTogglePlay={togglePlay}
          onStep={() => { setPlaying(false); setElapsed(t => Math.min(simulationDuration, t + 5)); }}
          onReset={() => { setPlaying(false); setElapsed(0); }}/>
      )}
    </section>
  );
}
