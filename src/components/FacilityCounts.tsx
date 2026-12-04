import { getDictionary, numberFormatter, type Lang } from '../i18n';
import { districtIds } from '../lib/calc';
import { countServedFacilities, facilityKinds, type FacilityCounts as Counts } from '../lib/facilities';

const mappedSchools = countServedFacilities(districtIds).school;

export function FacilityCoverageNote({ lang }: { lang: Lang }) {
  const labels = getDictionary(lang).facilities;
  return <p className="facility-coverage">
    {labels.coverage.replace('{n}', numberFormatter(lang, 0).format(mappedSchools))}{' '}
    <a href="https://www.gov.kz/memleket/entities/kyzylorda/activities/287" target="_blank" rel="noreferrer">{labels.coverageSource}</a>
  </p>;
}

export default function FacilityCounts({ lang, scope, counts }: {
  lang: Lang;
  scope: 'district' | 'branch';
  counts: Counts;
}) {
  const labels = getDictionary(lang).facilities;
  const integer = numberFormatter(lang, 0);
  const district = scope === 'district';
  const Heading = district ? 'h3' : 'h4';
  const headingId = 'facility-counts-' + scope;
  return <section className={district ? 'qt-panel facility-counts' : 'facility-counts'}
    data-scope={scope} aria-labelledby={headingId}>
    <Heading id={headingId} className="panel-line">{district ? labels.districtHeading : labels.branchHeading}</Heading>
    <dl>{facilityKinds.map(kind => <div className="layer-metric" key={kind}>
      <dt>{labels.kinds[kind]}</dt><dd data-kind={kind}>{integer.format(counts[kind])}</dd>
    </div>)}</dl>
    <p>{district ? labels.districtNote : labels.branchNote}{' '}
      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">{labels.attribution}</a>
    </p>
    <FacilityCoverageNote lang={lang}/>
  </section>;
}
