'use client';

import { getDictionary, numberFormatter, type Lang } from '../i18n';
import { Icon } from './Icons';
import { forecastNote } from './ScenarioResults';

export const timelineYears = 14;

interface Props {
  lang: Lang;
  baseYear: number;
  year: number;
  playing: boolean;
  criticalCount: number;
  total: number;
  hasPlans: boolean;
  includePlans: boolean;
  onYear: (year: number) => void;
  onTogglePlay: () => void;
  onIncludePlans: (value: boolean) => void;
}

/** Year slider under the overview map: replays synthetic demand growth district by district. */
export default function MapTimeline({
  lang, baseYear, year, playing, criticalCount, total, hasPlans, includePlans, onYear, onTogglePlay, onIncludePlans,
}: Props) {
  const d = getDictionary(lang);
  const t = d.timeline;
  const integer = numberFormatter(lang, 0);
  const calendarYear = String(baseYear + year);
  const critical = t.critical.replace('{n}', integer.format(criticalCount)).replace('{total}', integer.format(total));
  return <div className="map-timeline">
    <div className="timeline-row">
      <button type="button" className="qt-secondary timeline-play" onClick={onTogglePlay}
        aria-pressed={playing} title={playing ? t.pause : t.play} aria-label={playing ? t.pause : t.play}>
        <Icon name={playing ? 'pause' : 'play'} size={16}/>
      </button>
      <label className="timeline-slider">
        <span className="visually-hidden">{t.label}</span>
        <input type="range" min={0} max={timelineYears} step={1} value={year}
          aria-valuetext={calendarYear} onChange={event => onYear(Number(event.target.value))}/>
        <span className="timeline-ticks" aria-hidden="true">
          <span>{baseYear}</span><span>{baseYear + timelineYears / 2}</span><span>{baseYear + timelineYears}</span>
        </span>
      </label>
      <output className="timeline-year">{calendarYear}</output>
      <span className={'timeline-count' + (criticalCount ? ' has-critical' : '')}>{critical}</span>
      {hasPlans && <label className="timeline-plan">
        <input type="checkbox" checked={includePlans} onChange={event => onIncludePlans(event.target.checked)}/>
        {t.withPlan}
      </label>}
    </div>
    <p className="timeline-note">{forecastNote(lang)}</p>
  </div>;
}
