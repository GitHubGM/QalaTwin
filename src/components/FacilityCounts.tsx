import { getDictionary, numberFormatter, type Lang } from '../i18n';
import { facilityKinds, type FacilityCounts as Counts } from '../lib/facilities';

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
  </section>;
}
