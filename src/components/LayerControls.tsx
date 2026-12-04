'use client';

import { formatNumber, getDictionary, numberFormatter, type Lang } from '../i18n';
import { getDistrict, riskLevel, type DistrictId } from '../lib/calc';
import {
  maxMainGreenPercent, minMainGreenPercent, simulateJunction, simulationDuration,
  type TrafficPeriod, type TrafficSettings,
} from '../lib/junctions';
import type { MapMode, MapScenarioProps, Stage } from '../lib/map-scenario';
import { utilitySegments } from '../lib/network-layers';
import { countServedFacilities } from '../lib/facilities';
import FacilityCounts from './FacilityCounts';
import { Icon, type IconName } from './Icons';
import { RiskLabel } from './ScenarioResults';
import './layer-controls.css';

const modes = ['overview', 'water', 'traffic', 'electricity'] as const;
const modeIcon: Record<MapMode, IconName> = { overview: 'map', water: 'water', traffic: 'junction', electricity: 'electricity' };
const periods = ['offPeak', 'normal', 'rush'] as const;
const riskLevels = ['normal', 'high', 'critical'] as const;

interface ControlsProps {
  lang: Lang;
  mode: MapMode;
  onModeChange: (mode: MapMode) => void;
}

export function LayerControls({ lang, mode, onModeChange }: ControlsProps) {
  const t = getDictionary(lang).layers;
  return <div className="layer-toolbar" role="group" aria-label={t.label}>
    {modes.map(value => <button type="button" key={value} data-layer={value}
      aria-pressed={value === mode} onClick={() => onModeChange(value)}>
      <Icon name={modeIcon[value]} size={16} /><span>{t.modes[value]}</span>
    </button>)}
  </div>;
}

interface InspectorProps extends MapScenarioProps {
  lang: Lang;
  selected: DistrictId;
  onStageChange: (stage: Stage) => void;
  onTrafficSettingsChange: (settings: TrafficSettings) => void;
  playing: boolean;
  onTogglePlay: () => void;
  onStep: () => void;
  onReset: () => void;
}

function Metric({ label, value, unit, name }: { label: string; value: string; unit?: string; name: string }) {
  return <div className="layer-metric">
    <dt>{label}</dt><dd data-metric={name}>{value}{unit && <small> {unit}</small>}</dd>
  </div>;
}

function UtilityReadout({ lang, mode, plans, selected, stage }: InspectorProps) {
  const d = getDictionary(lang);
  if (mode !== 'water' && mode !== 'electricity') return null;
  const segment = utilitySegments(mode, plans).find(s => s.districtId === selected);
  if (!segment) return null;
  const t = d.layers;
  const quantity = formatNumber(lang, { maximumFractionDigits: mode === 'water' ? 2 : 4 });
  const load = stage === 'current' ? segment.before : segment.after;
  const total = stage === 'current' ? segment.current : segment.planned;
  const added = segment.planned - segment.current;
  return <>
    <div className="layer-util">
      <div className="layer-util-label"><span>{t.utilization}</span><RiskLabel d={d} risk={riskLevel(load)} /></div>
      <div className="layer-util-body"><strong data-metric="utilization">{numberFormatter(lang).format(load)}{d.common.percent}</strong>
        <div className={'layer-meter risk-' + riskLevel(load)} aria-hidden="true"><i style={{width: Math.max(0,Math.min(load,100))+'%'}}/></div>
      </div>
    </div>
    <dl className="layer-metrics">
      <Metric label={mode === 'water' ? t.flow : t.power} value={quantity.format(total)} unit={d.units[mode]} name="flow" />
      <Metric label={d.common.capacity} value={quantity.format(segment.capacity)} unit={d.units[mode]} name="capacity" />
      {stage === 'planned' && <Metric label={t.added} value={quantity.format(added)} unit={d.units[mode]} name="added" />}
    </dl>
    <p className="layer-served-areas"><Icon name="pin" size={14} /><span><b>{t.serves}</b> {segment.served.map(id => d.districts[id]).join(', ')}</span></p>
    {stage === 'planned' && added === 0 && <p className="layer-hint">{t.setPlan}</p>}
    <FacilityCounts lang={lang} scope="branch" counts={countServedFacilities(segment.served)}/>
  </>;
}

function TrafficReadout(props: InspectorProps) {
  const { lang, selected, stage, plans, trafficSettings, elapsed, playing, onTogglePlay, onStep, onReset, onTrafficSettingsChange } = props;
  const d = getDictionary(lang), t = d.layers;
  const state = simulateJunction(getDistrict(selected), stage === 'planned' ? plans[selected] ?? [] : [], trafficSettings, elapsed);
  const integer = numberFormatter(lang, 0), decimal = numberFormatter(lang);
  const finished = state.elapsed >= simulationDuration;
  const phaseName = state.phase === 'main' ? t.mainGreen : t.crossGreen;
  return <>
    <div className="layer-traffic-options">
      <label htmlFor="traffic-period">{t.period}
        <select id="traffic-period" value={trafficSettings.period}
          onChange={e => onTrafficSettingsChange({ ...trafficSettings, period: e.target.value as TrafficPeriod })}>
          {periods.map(p => <option key={p} value={p}>{t.periods[p]}</option>)}
        </select>
      </label>
      <label htmlFor="traffic-green-split"><span>{t.split} <b>{integer.format(trafficSettings.mainGreenPercent)}{d.common.percent}</b></span>
        <input id="traffic-green-split" type="range" min={minMainGreenPercent} max={maxMainGreenPercent} step={1}
          aria-valuetext={integer.format(trafficSettings.mainGreenPercent) + d.common.percent}
          value={trafficSettings.mainGreenPercent}
          onChange={e => onTrafficSettingsChange({ ...trafficSettings, mainGreenPercent: Number(e.target.value) })} />
      </label>
    </div>
    <div className="layer-player">
      <div className="layer-player-actions">
        <button type="button" data-action="play" onClick={onTogglePlay}>{playing ? t.pause : finished ? t.replay : t.play}</button>
        <button type="button" data-action="step" onClick={onStep} disabled={finished}>{t.step}</button>
        <button type="button" data-action="reset" onClick={onReset} disabled={state.elapsed === 0 && !playing}>{t.reset}</button>
      </div>
      <span role="timer" aria-label={t.clock} className="layer-clock"><b data-metric="elapsed">{integer.format(state.elapsed)}</b> / {integer.format(simulationDuration)} {t.seconds}</span>
    </div>
    <div className="layer-signal" role="group" aria-label={t.signal}><span className="layer-signal-dot" aria-hidden="true" />
      <b data-metric="phase">{phaseName}</b><span>{integer.format(state.phaseRemaining)} {t.seconds} {t.remaining}</span>
    </div>
    <dl className="layer-metrics layer-queue-metrics">
      <Metric label={t.approaches.main + ' · ' + t.queue} value={decimal.format(state.main.queue)} unit={t.vehicles} name="main-queue"/>
      <Metric label={t.approaches.side + ' · ' + t.queue} value={decimal.format(state.side.queue)} unit={t.vehicles} name="side-queue"/>
      <Metric label={t.served} value={decimal.format(state.served)} unit={t.vehicles} name="served"/>
      <Metric label={t.demand} value={integer.format(state.demandPerHour)} unit={d.units.transport} name="arrival-rate"/>
    </dl>
    <div className="layer-peak"><span>{t.trafficCapacity}</span><b data-metric="utilization">{decimal.format(state.load)}{d.common.percent}</b>
      <RiskLabel d={d} risk={state.risk} />
    </div>
  </>;
}

export function LayerInspector(props: InspectorProps) {
  const { lang, selected, mode, stage, onStageChange } = props;
  if (mode === 'overview') return null;
  const d = getDictionary(lang), t = d.layers;
  const name = mode === 'water' ? t.waterPipe : mode === 'electricity' ? t.powerFeeder : t.junction;
  return <section className={'layer-inspector layer-kind-' + mode} aria-labelledby="selected-feature">
    <div className="layer-inspector-head">
      <div className="layer-feature-heading"><span className="layer-icon"><Icon name={modeIcon[mode]} size={19}/></span>
        <div><small>{name}</small><h3 id="selected-feature">{d.districts[selected]}</h3></div>
      </div>
      <div className="layer-stage" role="group" aria-label={t.stageLabel}>
        {(['current','planned'] as const).map(value => <button type="button" key={value}
          data-stage={value} aria-pressed={value === stage} onClick={() => onStageChange(value)}>{t.stage[value]}</button>)}
      </div>
    </div>
    {mode === 'traffic' ? <TrafficReadout {...props} /> : <UtilityReadout {...props} />}
    <div className="layer-notes">
      <p>{mode === 'traffic' ? t.trafficGuide : t.utilityGuide}</p>
      <div className="layer-scale" role="group" aria-label={t.scale}>
        {riskLevels.map(risk => <RiskLabel key={risk} risk={risk} d={d}/>)}
      </div>
      <details><summary>{t.synthetic}</summary><p>{mode === 'traffic' ? t.trafficMethod + ' ' + t.runHint : t.utilityMethod}</p><p>{d.method.risk}</p></details>
    </div>
  </section>;
}
