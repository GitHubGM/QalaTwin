import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import type { AnalysisResponse } from '../lib/ai-analysis';
import type { SocialNeeds } from '../lib/social';
import { annualGrowth, forecastCriticalYears, forecastHorizon, measureCatalog, networks, type CriticalYearsForecast, type DistrictId, type Loads, type MeasureId, type Network, type RankedDistrict, type Risk } from '../lib/calc';
import { formatDate, formatNumber, formatSchoolBalance, getDictionary, localeFor, numberFormatter, type Dictionary, type Lang } from '../i18n';
import { Icon } from './Icons';
import ScenarioShare from './ScenarioShare';

export function RiskLabel({ risk, d }: { risk: Risk; d: Dictionary }) {
  return <span className={'risk-label risk-' + risk}><i aria-hidden="true" />{d.risks[risk]}</span>;
}

export function DataNotice({ d }: { d: Dictionary }) {
  return <span className="data-notice"><Icon name="info" size={15} />{d.common.dataNotice}</span>;
}

export function forecastNote(lang: Lang) {
  // Written as number + "%" like every other percentage here: percent style differs between kk-KZ and ru-KZ.
  const d = getDictionary(lang);
  const integer = numberFormatter(lang, 0);
  return networks.reduce((note, network) =>
    note.replace(`{${network}}`, integer.format(annualGrowth[network] * 100) + d.common.percent),
    d.results.forecastNote,
  );
}

export function forecastFormatters(lang: Lang) {
  const d = getDictionary(lang);
  const integer = numberFormatter(lang, 0);
  const plurals = new Intl.PluralRules(localeFor(lang));
  function formatDuration(years: number) {
    const category = plurals.select(years);
    const form = category === 'one' || category === 'few' ? category : 'other';
    return d.results.forecastYearCount[form].replace('{n}', integer.format(years));
  }
  function formatYear(year: number | null) {
    if (year === null) return d.results.forecastBeyond.replace('{n}', integer.format(forecastHorizon));
    if (year === 0) return d.results.forecastNow;
    return d.results.forecastInYears.replace('{duration}', formatDuration(year));
  }
  return { formatDuration, formatYear };
}

/** Capacity measures read "300 veh/h"; savings measures say they apply to the new objects' demand only. */
export function measureQuantity(lang: Lang, measureId: MeasureId, amount: number) {
  const d = getDictionary(lang);
  const definition = measureCatalog[measureId];
  const value = formatNumber(lang, { maximumFractionDigits: 3 }).format(amount);
  return definition.effect === 'capacity'
    ? value + ' ' + d.units[definition.network]
    : d.ai.percentOfNewDemand.replace('{n}', value);
}

function earlierOverload(forecast: CriticalYearsForecast, limiting: Network, formatDuration: (years: number) => string, d: Dictionary) {
  const ordered = [limiting, ...networks.filter(network => network !== limiting)];
  for (const network of ordered) {
    const { withoutPlan, withPlan } = forecast[network];
    if (withPlan === null || (withoutPlan !== null && withPlan >= withoutPlan)) continue;
    const message = withoutPlan === null ? d.results.forecastWithin : d.results.forecastEarlier;
    const years = withoutPlan === null ? forecastHorizon : withoutPlan - withPlan;
    return message.replace('{network}', d.networks[network]).replace('{duration}', formatDuration(years));
  }
}

export function MeasureEstimate({ estimate, lang }: { estimate: AnalysisResponse['measureEstimate']; lang: Lang }) {
  const labels = getDictionary(lang).ai.estimate;
  const cost = formatNumber(lang, { maximumFractionDigits: 2 }).format(estimate.costMillionKzt);
  return <div className="measure-estimate">
    <strong>{labels.heading}</strong>
    <dl>
      <div><dt>{labels.cost}</dt><dd>{cost} {labels.millionKzt}</dd></div>
      <div><dt>{labels.lead}</dt><dd>{numberFormatter(lang, 0).format(estimate.leadMonths)} {labels.months}</dd></div>
    </dl>
  </div>;
}

/** Animates a number from its previous value (or `from` on first show) to `value`; instant with reduced motion. */
function CountUp({ value, from, format }: { value: number; from: number; format: (n: number) => string }) {
  const [shown, setShown] = useState(from);
  const current = useRef(from);
  useEffect(() => {
    const start = current.current;
    if (start === value || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      current.current = value;
      setShown(value);
      return;
    }
    const began = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const progress = Math.min(1, (now - began) / 900);
      const next = start + (value - start) * (1 - (1 - progress) ** 3);
      current.current = next;
      setShown(next);
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <>{format(shown)}</>;
}

function Step({ actor, children }: { actor: string; children: ReactNode }) {
  return <li><span className="data-notice step-actor">{actor}</span>{children}</li>;
}

function RecommendationSteps({ analysis, lang }: { analysis: AnalysisResponse; lang: Lang }) {
  const details = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (details.current) details.current.open = window.matchMedia('(min-width: 600px)').matches;
  }, []);
  const d = getDictionary(lang);
  const labels = d.ai.steps;
  const percent = numberFormatter(lang);
  const integer = numberFormatter(lang, 0);
  const { bottlenecks } = analysis.report;
  const hasHistory = Boolean(analysis.rounds?.length);
  const rounds = hasHistory ? analysis.rounds : [
    { measures: analysis.report.measures, afterMeasures: analysis.afterMeasures },
  ];

  return <details ref={details} className="recommendation-steps">
    <summary>{labels.heading}</summary>
    <ol>
      <Step actor={labels.calculator}><strong>{labels.loads}</strong></Step>
      <Step actor={labels.ai}>
        <strong>{bottlenecks.length ? d.ai.bottlenecks : labels.noBottlenecks}</strong>
        <p>{labels.finalModel} · {analysis.model} · {d.ai.providers[analysis.provider]}</p>
        {bottlenecks.length > 0 && <ul>{bottlenecks.map(item =>
          <li key={item.network}>
            <b>{d.networks[item.network]}</b> <RiskLabel d={d} risk={item.severity}/>
            <p>{item.explanation}</p>
          </li>
        )}</ul>}
      </Step>
      {rounds.map((round, index) => {
        const peak = networks.reduce((highest, network) =>
          round.afterMeasures[network].load > round.afterMeasures[highest].load ? network : highest);
        const { load, risk } = round.afterMeasures[peak];
        return <Fragment key={index}>
          <Step actor={labels.ai}>
            <strong>{hasHistory && <>{d.ai.round.replace('{n}', integer.format(index + 1))} · </>}
              {round.measures.length ? d.ai.measures : labels.noMeasures}</strong>
            {round.measures.length > 0 && <ul>{round.measures.map(item => {
              return <li key={item.measureId}>
                <b>{d.measureNames[item.measureId]} · {measureQuantity(lang, item.measureId, item.amount)}</b>
                <p>{item.reason}</p>
                {/* How the measure is carried out: fixed text per measure, so it never depends on the model. */}
                <p className="measure-how"><b>{d.measureHow.label}:</b> {d.measureHow[item.measureId]}</p>
              </li>;
            })}</ul>}
          </Step>
          <Step actor={labels.calculator}>
            <strong>{d.ai.peakAfterMeasures}</strong>
            <div className="verified-peak">
              <span className="network-inline"><Icon name={peak}/>{d.networks[peak]}</span>
              <b>{percent.format(load)}{d.common.percent}</b> <RiskLabel d={d} risk={risk}/>
            </div>
          </Step>
        </Fragment>;
      })}
      {analysis.measureEstimate && <Step actor={labels.calculator}>
        <strong>{labels.verifiedEstimate}</strong>
        <MeasureEstimate estimate={analysis.measureEstimate} lang={lang}/>
      </Step>}
    </ol>
  </details>;
}

type ResultsProps = {
  loads: Loads;
  social: SocialNeeds;
  lang: Lang;
  district: DistrictId;
  ranked: RankedDistrict[];
  bestHasPlan: boolean;
  onVisitBest: () => void;
  remaining: number | null;
  report?: AnalysisResponse;
  aiStatus: 'loading' | 'error' | 'ready';
  regenerate: () => void;
  onInspectNetwork: (network: Network) => void;
  shareUrl: string | null;
  onShare: () => void;
};

export default function ScenarioResults(props: ResultsProps) {
  const { lang, district, ranked, shareUrl, onShare } = props;
  const d = getDictionary(lang);
  return <section className="scenario-results" id="scenario-results" tabIndex={-1} aria-labelledby="result-heading">
    <div className="results-heading">
      <div><span className="eyebrow"><Icon name="pin" size={14}/>{d.districts[district]}</span><h2 id="result-heading">{d.results.heading}</h2></div>
      <div className="results-actions"><DataNotice d={d}/><ScenarioShare lang={lang} url={shareUrl} onShare={onShare}/></div>
    </div>
    {ranked.length > 0 ? <DistrictResults {...props}/> : <p className="qt-panel impact-guide">{d.plan.empty}</p>}
  </section>;
}

function DistrictResults({ loads, social, lang, district, ranked, bestHasPlan, onVisitBest, remaining, report, aiStatus, regenerate, onInspectNetwork }: ResultsProps) {
  const [rankingExpanded, setRankingExpanded] = useState(false);
  const d = getDictionary(lang);
  const fmt = numberFormatter(lang);
  const integer = numberFormatter(lang, 0);
  const balance = social.schoolPlacesBalance;
  const pct = (n: number) => fmt.format(n) + d.common.percent;
  const critical = networks.filter(n => report?.afterMeasures[n].risk === 'critical');
  const limiting = ranked.find(item => item.districtId === district)?.network;
  const bestDistrict = ranked[0].districtId;
  const forecast = forecastCriticalYears(loads);
  const { formatDuration, formatYear } = forecastFormatters(lang);
  const earlier = limiting && earlierOverload(forecast, limiting, formatDuration, d);
  // "Where to build" comes from the calculated ranking, never from model prose.
  const best = ranked[0];
  const locationText = (bestDistrict === district ? d.ai.bestLocationCurrent : d.ai.bestLocation)
    .replace('{district}', d.districts[best.districtId])
    .replace('{load}', pct(best.maxLoad))
    .replace('{risk}', d.risks[best.risk].toLocaleLowerCase(localeFor(lang)));
  return <>
    <div className="qt-panel results-panel">
      {limiting && <div className="impact-highlight">
        <div><span>{d.results.highest}</span><strong><Icon name={limiting}/>{d.networks[limiting]}</strong></div>
        <div className="impact-change"><b>{pct(loads[limiting].before)}</b><Icon name="arrow" size={19}/><b><CountUp value={loads[limiting].after} from={loads[limiting].before} format={pct}/></b>
          <RiskLabel d={d} risk={loads[limiting].risk}/></div>
        {earlier && <p className="forecast-advance">{earlier}</p>}
      </div>}
      <div className="impact-map-link"><p className="impact-guide" id="impact-guide">{d.results.guide}</p>
        {limiting && <button type="button" className="qt-secondary" onClick={() => onInspectNetwork(limiting)}><Icon name="map" size={16}/>{d.layers.inspectOnMap}</button>}
      </div>
      <p id="forecast-guide" className="impact-guide forecast-guide">
        <b>{d.results.forecastOrder}</b>{' '}{forecastNote(lang)}
      </p>
      <div className="impact-table-wrap">
      <table className="impact-table" aria-describedby="impact-guide forecast-guide">
        <thead><tr><th>{d.common.network}</th><th>{d.results.before}</th><th>{d.results.after}</th><th>{d.results.increase}</th><th>{d.results.risk}</th><th>{d.results.forecastTitle}</th>{report && <th>{d.results.afterMeasures}</th>}</tr></thead>
        <tbody>{networks.map(n => <tr key={n}>
          <th scope="row"><span className="network-inline"><Icon name={n} />{d.networks[n]}</span></th>
          <td data-label={d.results.before}>{pct(loads[n].before)}</td><td data-label={d.results.after}><strong>{pct(loads[n].after)}</strong></td>
          <td data-label={d.results.increase}>+{pct(loads[n].increase)}</td><td data-label={d.results.risk}><RiskLabel d={d} risk={loads[n].risk}/></td>
          <td data-label={d.results.forecastTitle}><span className="forecast-pair">
            <span>{formatYear(forecast[n].withoutPlan)}</span>{' → '}<span>{formatYear(forecast[n].withPlan)}</span>
          </span></td>
          {report && <td data-label={d.results.afterMeasures}><strong>{pct(report.afterMeasures[n].load)}</strong> <RiskLabel d={d} risk={report.afterMeasures[n].risk}/></td>}
        </tr>)}</tbody>
      </table>
      </div>
      {critical.length > 0 && <p className="alert-row"><Icon name="alert" />{d.results.stillCritical} · {critical.map(n => d.networks[n]).join(', ')}</p>}
      {remaining !== null && <div className="result-headroom"><Icon name="person" size={21}/><div><strong>{d.results.headroom}</strong><small>{d.results.headroomHint}</small></div><b>{numberFormatter(lang, 0).format(remaining)}</b></div>}
    </div>
    <section className="qt-panel social-panel" aria-labelledby="social-heading">
      <div className="panel-line">
        <span className="square-icon"><Icon name="school" size={19}/></span>
        <h3 id="social-heading">{d.results.socialTitle}</h3>
      </div>
      <dl className="social-metrics">
        <div><dt>{d.results.socialSchoolRequired}</dt><dd>{integer.format(social.schoolPlacesRequired)}</dd></div>
        <div><dt>{d.results.socialKindergartenRequired}</dt><dd>{integer.format(social.kindergartenPlacesRequired)}</dd></div>
        <div><dt>{d.results.socialSchoolPlanned}</dt><dd>{integer.format(social.schoolPlacesPlanned)}</dd></div>
        <div>
          <dt>{d.results.socialBalance}</dt>
          <dd><span className={'risk-label risk-' + (balance < 0 ? 'critical' : 'normal')}>
            <i aria-hidden="true"/>{formatSchoolBalance(lang, balance)}
          </span></dd>
        </div>
      </dl>
      <p className="data-notice"><Icon name="info" size={15}/>{d.results.socialNorm}</p>
    </section>
    <div className="analysis-grid">
      <section className="qt-panel ranking-panel"><div className="panel-line"><span className="square-icon"><Icon name="bars" size={19}/></span><h3>{d.ranking.heading}</h3></div><p className="panel-intro">{d.ranking.description}</p>
        {bestDistrict !== district && (
          <button type="button" className={bestHasPlan ? 'ranking-open' : 'qt-secondary ranking-move'} onClick={onVisitBest}>
            {(bestHasPlan ? d.ranking.open : d.ranking.move).replace('{district}', d.districts[bestDistrict])}
          </button>
        )}
        <ol className="rank-list" id="district-ranking-list" data-expanded={rankingExpanded}>
          {ranked.map((item, index) => <li key={item.districtId} value={index + 1}
            aria-current={item.districtId === district ? 'true' : undefined}>
          <span className="rank-index">{numberFormatter(lang,0).format(index + 1)}</span>
          <div><b>{d.districts[item.districtId]}</b><small>{d.networks[item.network]}</small></div>
          <div className="rank-score"><b>{pct(item.maxLoad)}</b><RiskLabel risk={item.risk} d={d}/></div>
        </li>)}</ol>
        {ranked.length > 5 && <button type="button" className="qt-secondary ranking-toggle"
          aria-expanded={rankingExpanded} aria-controls="district-ranking-list"
          onClick={() => setRankingExpanded(expanded => !expanded)}>
          {rankingExpanded ? d.ranking.showFewer : d.ranking.showAll.replace('{n}', integer.format(ranked.length))}
        </button>}
      </section>
      <section className="qt-panel analysis-panel" aria-labelledby="ai-heading">
        <div className="panel-line"><span className="square-icon ai-icon"><Icon name="spark" size={19}/></span><h3 id="ai-heading">{d.ai.heading}</h3></div>
        {aiStatus === 'loading' && <p className="ai-status" role="status"><span className="spinner"/>{d.ai.loading}</p>}
        {aiStatus === 'error' && <div className="ai-status" role="status"><Icon name="info"/><span>{d.ai.unavailable}</span></div>}
        {report && limiting && <p className="ai-calculator">
          <span className="data-notice step-actor">{d.ai.steps.calculator}</span>
          <span className="network-inline"><Icon name={limiting}/>{d.networks[limiting]}</span>
          <b>{pct(loads[limiting].before)} → {pct(loads[limiting].after)}</b>
          <RiskLabel d={d} risk={loads[limiting].risk}/>
        </p>}
        {report && <div className="ai-prose">
          <p>{report.report.summary}</p>
          <RecommendationSteps analysis={report} lang={lang}/>
          <dl className="ai-metadata"><div><dt>{d.ai.generatedAt}</dt><dd>{formatDate(lang,new Date(report.generatedAt),'dateTime')}</dd></div><div><dt>{d.ai.duration}</dt><dd>{fmt.format(report.durationMs / 1000)} {d.ai.seconds}</dd></div></dl>
        </div>}
        <div className="ai-prose ai-facts">
          <h4>{d.ai.location}</h4>
          <p className="ai-location"><span className="data-notice step-actor">{d.ai.steps.calculator}</span>{locationText}</p>
          <h4>{d.ai.limitations}</h4><p>{d.ai.limitationsText}</p>
        </div>
        {aiStatus !== 'loading' && <button className="qt-secondary regen" type="button" onClick={regenerate}><Icon name="retry" size={16}/>{d.ai.regenerate}</button>}
      </section>
    </div>
  </>;
}
