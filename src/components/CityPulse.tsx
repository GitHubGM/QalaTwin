'use client';

import { useMemo } from 'react';
import { getDictionary, numberFormatter, type Lang } from '../i18n';
import {
  calculate, districtIds, forecastCriticalYears, forecastHorizon, getDistrict, networks, riskLevel,
  type DistrictId, type PlannedObject, type Risk,
} from '../lib/calc';
import type { PlansByDistrict } from '../lib/network-layers';
import { socialNeeds } from '../lib/social';
import { loadStatistics } from '../lib/temporal';

/** Ring gauge: share of a whole, coloured by risk. */
function Ring({ value, max, risk, children }: { value: number; max: number; risk: Risk; children: React.ReactNode }) {
  const r = 19, c = 2 * Math.PI * r;
  return <span className={'pulse-ring risk-' + risk}>
    <svg viewBox="0 0 48 48" aria-hidden="true">
      <circle cx="24" cy="24" r={r} className="track"/>
      <circle cx="24" cy="24" r={r} className="value" strokeDasharray={`${c * Math.min(1, value / max)} ${c}`}/>
    </svg>
    <b>{children}</b>
  </span>;
}

/** Small 24-hour load curve with the 90% threshold. */
function Spark({ values, risk }: { values: number[]; risk: Risk }) {
  const w = 96, h = 30, low = Math.min(...values, 60) - 4, high = Math.max(...values, 100);
  const y = (v: number) => h - (v - low) / (high - low) * h;
  const d = values.map((v, i) => (i ? 'L' : 'M') + (i * w / (values.length - 1)).toFixed(1) + ' ' + y(v).toFixed(1)).join(' ');
  return <svg className={'pulse-spark risk-' + risk} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
    <line x1="0" x2={w} y1={y(90)} y2={y(90)} className="threshold"/>
    <path d={d}/>
  </svg>;
}

/** City-wide indicators in a control-room strip, recomputed from the same calculator as the rest of the app. */
export default function CityPulse({ lang, plans, selected }: {
  lang: Lang; plans: PlansByDistrict; selected: DistrictId;
}) {
  const d = getDictionary(lang);
  const p = d.pulse;
  const fmt = numberFormatter(lang);
  const int = numberFormatter(lang, 0);
  const objects = useMemo(() => districtIds.flatMap(id => plans[id] ?? []) as PlannedObject[], [plans]);
  const hasPlan = objects.length > 0;

  const summary = useMemo(() => {
    const peaks = districtIds.map(id => {
      const loads = calculate(getDistrict(id), plans[id] ?? []);
      const network = networks.reduce((worst, n) => loads[n].after > loads[worst].after ? n : worst);
      return { id, network, load: loads[network].after, before: loads[network].before, loads };
    });
    const city = peaks.reduce((worst, peak) => peak.load > worst.load ? peak : worst);
    const own = peaks.find(peak => peak.id === selected)!;
    const forecast = forecastCriticalYears(own.loads);
    const years = Math.min(...networks.map(n => forecast[n].withPlan ?? Infinity));
    const day = loadStatistics(getDistrict(selected), plans[selected] ?? [], own.network).day.map(point => point.with);
    return {
      critical: peaks.filter(peak => riskLevel(peak.load) === 'critical').length,
      city, own, years, day, social: socialNeeds(objects),
    };
  }, [plans, selected, objects]);

  const pct = (value: number) => fmt.format(value) + d.common.percent;
  const { critical, city, own, years, day, social } = summary;
  const people = objects.reduce((sum, object) => sum + object.people, 0);
  const yearsRisk: Risk = years === 0 ? 'critical' : years <= 3 ? 'high' : 'normal';

  return (
    <section className="city-pulse" aria-label={p.label}>
      <article className="pulse-tile">
        <h3>{p.critical}</h3>
        <Ring value={critical} max={districtIds.length} risk={critical ? 'critical' : 'normal'}>{int.format(critical)}</Ring>
        <small>/ {int.format(districtIds.length)} · {hasPlan ? p.planned : p.current}</small>
      </article>
      <article className={'pulse-tile risk-' + riskLevel(city.load)}>
        <h3>{p.peak}</h3>
        <strong className="risk-text">{pct(city.load)}</strong>
        <small>{d.districts[city.id]} · {d.networks[city.network]}</small>
      </article>
      <article className={'pulse-tile risk-' + riskLevel(own.load)}>
        <h3>{p.selected} · {d.districts[selected]}</h3>
        <div className="pulse-row">
          <strong className="risk-text">{hasPlan && own.load !== own.before ? <><span>{pct(own.before)}</span>→ </> : null}{pct(own.load)}</strong>
          <Spark values={day} risk={riskLevel(own.load)}/>
        </div>
        <small>{d.networks[own.network]}</small>
      </article>
      <article className="pulse-tile">
        <h3>{p.people}</h3>
        <strong>{int.format(people)}</strong>
        <small>{d.plan.objects} {int.format(objects.length)}</small>
      </article>
      <article className={'pulse-tile risk-' + (social.schoolPlacesBalance < 0 ? 'high' : 'normal')}>
        <h3>{p.schools}</h3>
        <strong className="risk-text">{social.schoolPlacesBalance < 0 ? int.format(social.schoolPlacesBalance) : p.schoolsOk}</strong>
        <small>{d.results.socialSchoolRequired} {int.format(social.schoolPlacesRequired)}</small>
      </article>
      <article className={'pulse-tile risk-' + yearsRisk}>
        <h3>{p.years}</h3>
        <Ring value={Number.isFinite(years) ? forecastHorizon - years : 0} max={forecastHorizon} risk={yearsRisk}>
          {years === 0 ? '!' : Number.isFinite(years) ? int.format(years) : '∞'}
        </Ring>
        <small>{years === 0 ? p.now : Number.isFinite(years) ? p.yearsShort.replace('{n}', int.format(years)) : p.beyond.replace('{n}', int.format(forecastHorizon))}</small>
      </article>
    </section>
  );
}
