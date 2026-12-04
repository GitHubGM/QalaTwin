import { formatSchoolBalance, getDictionary, localeFor, numberFormatter, type Lang } from "../i18n";
import { forecastCriticalYears, networks, objectTypes, type DistrictId, type Loads, type PlannedObject, type RankedDistrict } from "../lib/calc";
import type { AnalysisResponse } from "../lib/ai-analysis";
import type { SocialNeeds } from "../lib/social";
import { BrandMark } from "./Icons";
import { MeasureEstimate, forecastFormatters, measureQuantity } from "./ScenarioResults";

interface PrintReportProps {
  lang: Lang;
  district: DistrictId;
  objects: readonly PlannedObject[];
  loads: Loads;
  social: SocialNeeds;
  best?: RankedDistrict;
  analysis?: AnalysisResponse;
  analysisFailed: boolean;
}

/** One-page brief for the akimat, printed with the browser's print button. Every number comes from the calculator. */
export default function PrintReport({
  lang, district, objects, loads, social, best, analysis, analysisFailed,
}: PrintReportProps) {
  const d = getDictionary(lang);
  const decimal = numberFormatter(lang);
  const integer = numberFormatter(lang, 0);
  const percent = (value: number) => decimal.format(value) + d.common.percent;
  const { formatYear } = forecastFormatters(lang);
  const forecast = forecastCriticalYears(loads);
  const today = new Intl.DateTimeFormat(localeFor(lang), { dateStyle: "long" }).format(new Date());
  const groups = objectTypes.flatMap(type => {
    const group = objects.filter(object => object.type === type);
    if (!group.length) return [];
    const min = group.reduce((n, object) => Math.min(n, object.floors), 25);
    const max = group.reduce((n, object) => Math.max(n, object.floors), 1);
    return [{
      type,
      count: group.length,
      floors: min === max ? integer.format(min) : integer.format(min) + "–" + integer.format(max),
      people: group.reduce((sum, object) => sum + object.people, 0),
    }];
  });
  let section = 0;
  const heading = (text: string) => <h2>{integer.format(++section)}. {text}</h2>;

  return (
    <section className="print-report">
      <header className="print-header">
        <div className="print-brand"><BrandMark />{d.brand.name}</div>
        <dl>
          <div><dt>{d.brief.date}</dt><dd>{today}</dd></div>
          <div><dt>{d.common.district}</dt><dd>{d.page.city} · {d.districts[district]}</dd></div>
        </dl>
      </header>
      <h1>{d.brief.title}</h1>

      {groups.length > 0 && <>
        {heading(d.plan.heading)}
        <table>
          <thead><tr><th>{d.form.type}</th><th>{d.plan.objects}</th><th>{d.form.floors}</th><th>{d.form.people}</th></tr></thead>
          <tbody>{groups.map(group => (
            <tr key={group.type}>
              <th>{d.types[group.type]}</th>
              <td>{integer.format(group.count)}</td>
              <td>{group.floors}</td>
              <td>{integer.format(group.people)}</td>
            </tr>
          ))}</tbody>
        </table>
      </>}

      {heading(d.brief.loads)}
      <table>
        <thead><tr>
          <th>{d.common.network}</th><th>{d.common.before}</th><th>{d.common.after}</th>
          <th>{d.results.risk}</th><th>{d.results.forecastTitle}</th>
          {analysis && <th>{d.common.afterMeasures}</th>}
        </tr></thead>
        <tbody>{networks.map(n => (
          <tr key={n}>
            <th>{d.networks[n]}</th><td>{percent(loads[n].before)}</td><td><b>{percent(loads[n].after)}</b></td>
            <td>{d.risks[loads[n].risk]}</td>
            <td>{formatYear(forecast[n].withoutPlan)} → {formatYear(forecast[n].withPlan)}</td>
            {analysis && <td>{percent(analysis.afterMeasures[n].load)} · {d.risks[analysis.afterMeasures[n].risk]}</td>}
          </tr>
        ))}</tbody>
      </table>

      {objects.length > 0 && <>
        {heading(d.results.socialTitle)}
        <table className="print-compact">
          <tbody>
            <tr><th>{d.results.socialSchoolRequired}</th><td>{integer.format(social.schoolPlacesRequired)}</td></tr>
            <tr><th>{d.results.socialKindergartenRequired}</th><td>{integer.format(social.kindergartenPlacesRequired)}</td></tr>
            <tr><th>{d.results.socialSchoolPlanned}</th><td>{integer.format(social.schoolPlacesPlanned)}</td></tr>
            <tr><th>{d.results.socialBalance}</th><td><b>{formatSchoolBalance(lang, social.schoolPlacesBalance)}</b></td></tr>
          </tbody>
        </table>
        <p className="print-note">{d.results.socialNorm}</p>
      </>}

      {analysis && <>
        {heading(d.brief.measures)}
        {analysis.report.measures.length > 0 ? <>
          <ul className="print-measures">{analysis.report.measures.map(item => (
            <li key={item.measureId}><b>{d.measureNames[item.measureId]}</b> · {measureQuantity(lang, item.measureId, item.amount)}</li>
          ))}</ul>
          {analysis.measureEstimate && <MeasureEstimate estimate={analysis.measureEstimate} lang={lang}/>}
        </> : <p>{d.brief.noMeasures}</p>}
      </>}

      {best && <>
        {heading(d.ai.location)}
        <p>{d.districts[best.districtId]} · {d.ranking.best} {percent(best.maxLoad)} · {d.risks[best.risk]}</p>
      </>}

      {objects.length > 0 && <>
        {heading(d.brief.conclusion)}
        {analysis ? <>
          <p className="print-summary">{analysis.report.summary}</p>
          <p className="print-note">{d.ai.model} · {analysis.model} · {d.ai.providers[analysis.provider]} · {new Intl.DateTimeFormat(localeFor(lang), { dateStyle: "short", timeStyle: "short" }).format(new Date(analysis.generatedAt))}</p>
        </> : <p>{analysisFailed ? d.ai.unavailable : d.ai.loading}</p>}
      </>}

      <div className="print-signatures">
        <div><span>{d.brief.preparedBy}</span><i /></div>
        <div><span>{d.brief.checkedBy}</span><i /></div>
      </div>
      <p className="print-note print-disclaimer">{d.brief.disclaimer} {d.method.assumptions}</p>
    </section>
  );
}
