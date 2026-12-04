'use client';

import { useMemo, useState } from 'react';
import { getDictionary, numberFormatter, type Lang } from '../i18n';
import { getDistrict, networks, riskLevel, type DistrictId, type Network, type PlannedObject } from '../lib/calc';
import { loadStatistics, seasonIds, type SeriesPoint } from '../lib/temporal';
import { Icon } from './Icons';

type Period = 'day' | 'week' | 'year' | 'season';
const capitalize = (text: string) => text.charAt(0).toLocaleUpperCase() + text.slice(1);
const periods: Period[] = ['day', 'week', 'year', 'season'];
const width = 1100, height = 260, pad = { top: 16, right: 16, bottom: 30, left: 40 };

/** Y range that always shows the 90% threshold and leaves room above the highest value. */
function range(points: SeriesPoint[]) {
  const values = points.flatMap(p => [p.without, p.with]);
  const low = Math.max(0, Math.floor((Math.min(...values) - 8) / 10) * 10);
  const high = Math.max(100, Math.ceil((Math.max(...values) + 4) / 10) * 10);
  return { low, high };
}

function Chart({ points, labels, kind, lang, hasPlan }: {
  points: SeriesPoint[]; labels: string[]; kind: 'line' | 'bars'; lang: Lang; hasPlan: boolean;
}) {
  const d = getDictionary(lang);
  const fmt = numberFormatter(lang);
  const { low, high } = range(points);
  const x0 = pad.left, x1 = width - pad.right, y0 = pad.top, y1 = height - pad.bottom;
  const y = (value: number) => y1 - (value - low) / (high - low) * (y1 - y0);
  const step = (x1 - x0) / points.length;
  const cx = (i: number) => x0 + step * (i + 0.5);
  // Gridlines at round values, skipping any too close to the bottom or top label.
  const ticks = [low, ...[25, 50, 75, 90, 100].filter(t => t >= low + 8 && t <= high - 8), high];
  const path = (key: keyof SeriesPoint) => points.map((p, i) => (i ? 'L' : 'M') + cx(i).toFixed(1) + ' ' + y(p[key]).toFixed(1)).join(' ');
  const area = path('with') + ` L ${cx(points.length - 1).toFixed(1)} ${y1} L ${cx(0).toFixed(1)} ${y1} Z`;
  const tip = (i: number) => `${labels[i]} · ${d.stats.without} ${fmt.format(points[i].without)}%`
    + (hasPlan ? ` · ${d.stats.with} ${fmt.format(points[i].with)}%` : '');
  const labelEvery = points.length > 12 ? 3 : 1;
  return (
    <svg className="stat-chart" viewBox={`0 0 ${width} ${height}`} role="img"
      aria-label={labels.map((label, i) => tip(i)).join('; ')}>
      <defs>
        <linearGradient id="stat-area" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="var(--stat-with)" stopOpacity="0.32"/>
          <stop offset="100%" stopColor="var(--stat-with)" stopOpacity="0"/>
        </linearGradient>
      </defs>
      {ticks.map(t => <g key={t} className={'stat-grid' + (t === 90 ? ' is-critical' : t === 75 ? ' is-high' : '')}>
        <line x1={x0} x2={x1} y1={y(t)} y2={y(t)}/>
        <text x={x0 - 8} y={y(t) + 4} textAnchor="end">{t}%</text>
      </g>)}
      {kind === 'line' ? <>
        {hasPlan && <path className="stat-area" d={area}/>}
        <path className="stat-line is-without" d={path('without')}/>
        {hasPlan && <path className="stat-line is-with" d={path('with')}/>}
        {points.map((p, i) => <g key={i} className="stat-point">
          <rect x={cx(i) - step / 2} y={y0} width={step} height={y1 - y0}/>
          <circle cx={cx(i)} cy={y(hasPlan ? p.with : p.without)} r={3.5}
            className={'risk-dot risk-' + riskLevel(hasPlan ? p.with : p.without)}/>
          <title>{tip(i)}</title>
        </g>)}
      </> : points.map((p, i) => {
        const bar = Math.min(28, step / (hasPlan ? 2.6 : 1.6));
        const left = cx(i) - (hasPlan ? bar : bar / 2);
        return <g key={i} className="stat-bars">
          <rect className="is-without" x={left} y={y(p.without)} width={bar - 2} height={y1 - y(p.without)} rx={3}/>
          {hasPlan && <rect className={'is-with risk-' + riskLevel(p.with)} x={left + bar} y={y(p.with)} width={bar - 2} height={y1 - y(p.with)} rx={3}/>}
          <title>{tip(i)}</title>
        </g>;
      })}
      {labels.map((label, i) => i % labelEvery === 0 &&
        <text key={i} className="stat-x" x={cx(i)} y={height - 10} textAnchor="middle">{label}</text>)}
    </svg>
  );
}

export default function LoadStatistics({ lang, districtId, objects }: {
  lang: Lang; districtId: DistrictId; objects: readonly PlannedObject[];
}) {
  const d = getDictionary(lang);
  const s = d.stats;
  // Month and weekday names are stored as "|"-separated strings in the dictionaries.
  const list = (value: string) => value.split('|');
  const months = list(s.months), monthsGenitive = list(s.monthsGenitive), monthsShort = list(s.monthsShort), weekdays = list(s.weekdays);
  const fmt = numberFormatter(lang);
  const int = numberFormatter(lang, 0);
  const [period, setPeriod] = useState<Period>('day');
  const [network, setNetwork] = useState<Network>('electricity');
  const hasPlan = objects.length > 0;
  const stats = useMemo(() => loadStatistics(getDistrict(districtId), objects, network), [districtId, objects, network]);
  const pct = (value: number) => fmt.format(value) + d.common.percent;
  const pair = (p: SeriesPoint, format: (value: number) => string) =>
    hasPlan ? <>{format(p.without)}<i>→</i><b className={'risk-text risk-' + riskLevel(p.with)}>{format(p.with)}</b></>
      : <b className={'risk-text risk-' + riskLevel(p.without)}>{format(p.without)}</b>;
  const heaviestHour = stats.day.reduce((best, p, i) => p.with > stats.day[best].with ? i : best, 0);
  const month = monthsGenitive[stats.peakMonth];
  const hours = Array.from({ length: 24 }, (_, h) => String(h).padStart(2, '0') + ':00');

  return (
    <section className="qt-panel load-stats" aria-labelledby="stats-heading">
      <header className="stats-heading">
        <div className="panel-line"><span className="square-icon"><Icon name="chart" size={20}/></span>
          <div><h2 id="stats-heading">{s.heading}</h2><p>{s.subtitle.replace('{district}', d.districts[districtId])}</p></div>
        </div>
        <div className="stats-controls">
          <div className="segmented" role="tablist" aria-label={s.heading}>
            {periods.map(value => <button key={value} type="button" role="tab" aria-selected={period === value}
              onClick={() => setPeriod(value)}>{s.tabs[value]}</button>)}
          </div>
          <div className="segmented is-networks" role="group" aria-label={d.common.networks}>
            {networks.map(value => <button key={value} type="button" aria-pressed={network === value}
              onClick={() => setNetwork(value)}><Icon name={value} size={15}/>{d.networks[value]}</button>)}
          </div>
        </div>
      </header>

      <dl className="stats-kpis">
        <div><dt>{s.peak}</dt><dd>{pair(stats.peakHour, pct)}</dd></div>
        <div><dt>{s.average}</dt><dd>{pair(stats.averageYear, pct)}</dd></div>
        <div><dt>{s.criticalHours}</dt><dd>{pair(stats.criticalHoursYear, value => int.format(value))}<small>{s.perYear}</small></dd></div>
        <div><dt>{s.peakMonth}</dt><dd><b>{months[stats.peakMonth]}</b></dd></div>
        <div><dt>{s.peakHour}</dt><dd><b>{hours[heaviestHour]}</b></dd></div>
      </dl>

      {period === 'season' ? (
        <div className="season-grid">
          {seasonIds.map(id => {
            const season = stats.season[id];
            return <article key={id} className={'season-card risk-' + season.risk}>
              <h3>{s.seasons[id]}</h3>
              <dl>
                <div><dt>{s.peak}</dt><dd>{pair(season.peak, pct)}</dd></div>
                <div><dt>{s.average}</dt><dd>{pair(season.average, pct)}</dd></div>
                <div><dt>{s.criticalHours}</dt><dd>{pair(season.criticalHours, value => int.format(value))}</dd></div>
              </dl>
              <div className="season-meter" aria-hidden="true">
                <i className="is-without" style={{ width: Math.min(100, season.peak.without) + '%' }}/>
                {hasPlan && <i className="is-with" style={{ width: Math.min(100, season.peak.with) + '%' }}/>}
                <s/>
              </div>
            </article>;
          })}
          <p className="stats-caption">{s.seasonCaption}</p>
        </div>
      ) : (
        <figure className="stats-figure">
          {period === 'day' && <Chart lang={lang} hasPlan={hasPlan} kind="line" points={stats.day} labels={hours}/>}
          {period === 'week' && <Chart lang={lang} hasPlan={hasPlan} kind="bars" points={stats.week} labels={weekdays}/>}
          {period === 'year' && <Chart lang={lang} hasPlan={hasPlan} kind="line" points={stats.year} labels={monthsShort}/>}
          <figcaption className="stats-caption">
            {capitalize(period === 'day' ? s.dayCaption.replace('{month}', month) : period === 'week' ? s.weekCaption.replace('{month}', month) : s.yearCaption)}
            <span className="stats-legend">
              <span className="is-without">{s.without}</span>
              {hasPlan && <span className="is-with">{s.with}</span>}
              <span className="is-threshold">{s.threshold}</span>
            </span>
          </figcaption>
        </figure>
      )}
      <p className="stats-note"><Icon name="info" size={14}/>{s.note}</p>
    </section>
  );
}
