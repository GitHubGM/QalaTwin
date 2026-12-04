import { getDictionary, numberFormatter, type Lang } from "../i18n";
import { networks, objectTypes, type DistrictId, type Loads, type PlannedObject, type RankedDistrict } from "../lib/calc";
import type { AnalysisResponse } from "../lib/ai-analysis";
import type { SocialNeeds } from "../lib/social";
import { BrandMark } from "./Icons";
import { DataNotice, MeasureEstimate } from "./ScenarioResults";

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

export default function PrintReport({
  lang, district, objects, loads, social, best, analysis, analysisFailed,
}: PrintReportProps) {
  const d = getDictionary(lang);
  const decimal = numberFormatter(lang);
  const integer = numberFormatter(lang, 0);
  const signed = new Intl.NumberFormat(lang, { signDisplay: "exceptZero" });
  const percent = (value: number) => decimal.format(value) + d.common.percent;
  const groups = objectTypes.flatMap(type => {
    const group = objects.filter(object => object.type === type);
    if (!group.length) return [];
    const min = group.reduce((n, object) => Math.min(n, object.floors), 25);
    const max = group.reduce((n, object) => Math.max(n, object.floors), 1);
    return [{
      type,
      count: group.length,
      floors: min === max ? integer.format(min) : integer.format(min) + '–' + integer.format(max),
      people: group.reduce((sum, object) => sum + object.people, 0),
    }];
  });

  return (
    <section className="print-report">
      <div className="print-brand"><BrandMark />{d.brand.name}</div>
      <h1>{d.page.printTitle}</h1>
      <p>{d.page.city} · {d.districts[district]} · {d.plan.objects} {integer.format(objects.length)}</p>
      <DataNotice d={d} />
      {groups.length > 0 && (
        <table>
          <caption>{d.plan.heading}</caption>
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
      )}
      <table>
        <caption>{d.results.heading}</caption>
        <thead><tr>
          <th>{d.common.network}</th><th>{d.common.before}</th><th>{d.common.after}</th>
          <th>{d.results.increase}</th><th>{d.results.risk}</th>
          {analysis && <th>{d.common.afterMeasures}</th>}
        </tr></thead>
        <tbody>{networks.map(n => (
          <tr key={n}>
            <th>{d.networks[n]}</th><td>{percent(loads[n].before)}</td><td>{percent(loads[n].after)}</td>
            <td>+{percent(loads[n].increase)}</td><td>{d.risks[loads[n].risk]}</td>
            {analysis && <td>{percent(analysis.afterMeasures[n].load)} · {d.risks[analysis.afterMeasures[n].risk]}</td>}
          </tr>
        ))}</tbody>
      </table>
      {best && <p><b>{d.ranking.best}</b> · {d.districts[best.districtId]} · {percent(best.maxLoad)}</p>}
      {objects.length > 0 && <p className="print-social">{d.results.socialPrint
        .replace('{school}', integer.format(social.schoolPlacesRequired))
        .replace('{kindergarten}', integer.format(social.kindergartenPlacesRequired))
        .replace('{planned}', integer.format(social.schoolPlacesPlanned))
        .replace('{balance}', signed.format(social.schoolPlacesBalance))}</p>}
      {analysis ? (
        <>
          <h2>{d.ai.heading}</h2>
          <p className="print-summary">{analysis.report.summary}</p>
          {analysis.measureEstimate && <MeasureEstimate estimate={analysis.measureEstimate} lang={lang}/>}
          <p>{d.ai.model} · {analysis.model} · {d.ai.providers[analysis.provider]} · {new Intl.DateTimeFormat(lang, { dateStyle: 'short', timeStyle: 'short' }).format(new Date(analysis.generatedAt))}</p>
        </>
      ) : objects.length > 0 && <p>{analysisFailed ? d.ai.unavailable : d.ai.loading}</p>}
      <p>{d.method.assumptions}</p>
    </section>
  );
}
