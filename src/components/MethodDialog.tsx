import { useEffect, useRef } from 'react';
import { coefficients, forecastHorizon, objectTypes, networks } from '../lib/calc';
import { getDictionary, type Lang } from '../i18n';
import { Icon } from './Icons';
import { DataNotice, forecastNote } from './ScenarioResults';
import LanguageSwitch from './LanguageSwitch';
import { FacilityCoverageNote } from './FacilityCounts';

export default function MethodDialog({ lang, onClose, onLanguage }: { lang: Lang; onClose: () => void; onLanguage: (next: Lang) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const d = getDictionary(lang);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return <dialog className="method-dialog" ref={ref} aria-labelledby="method-title" onCancel={onClose} onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="method-content">
      <div className="method-toolbar"><header><div className="panel-line"><span className="square-icon"><Icon name="book"/></span><h2 id="method-title">{d.method.heading}</h2></div><button className="icon-button" type="button" onClick={onClose} aria-label={d.common.close} autoFocus><Icon name="close"/></button></header>
      <div className="method-tools"><DataNotice d={d}/><LanguageSwitch lang={lang} onChange={onLanguage}/></div></div><p>{d.method.assumptions}</p>
      <h3>{d.method.coefficients}</h3>
      <div className="coefficient-wrap"><table className="coefficient-table"><thead><tr><th>{d.form.type}</th>{networks.map(n => <th key={n}>{d.networks[n]}<small>{n === 'electricity' ? d.method.kw : d.units[n]}</small></th>)}</tr></thead><tbody>{objectTypes.map(t => <tr key={t}><th>{d.types[t]}</th>{networks.map(n => <td key={n}>{new Intl.NumberFormat(lang,{maximumFractionDigits:3}).format(coefficients[t][n])}</td>)}</tr>)}</tbody></table></div>
      <ul>{(['added','electricity','loads','increase','risk','headroom','measures','measureEstimates'] as const).map(k => <li key={k}>{d.method[k]}</li>)}</ul>
      <h3>{d.results.forecastTitle}</h3>
      <p>{forecastNote(lang)}</p>
      <p>{d.method.forecastCalculation.replaceAll('{n}', new Intl.NumberFormat(lang).format(forecastHorizon))}</p>
      <h3>{d.results.socialTitle}</h3>
      <p>{d.results.socialNorm}</p>
      <p>{d.method.socialCalculation}</p>
      <p><a href="https://www.gov.kz/org/almaty/press/news/details/303740?lang=ru" target="_blank" rel="noreferrer">{d.method.socialSource}</a></p>
      <h3>{d.facilities.districtHeading}</h3>
      <p>{d.facilities.method}</p>
      <FacilityCoverageNote lang={lang}/>
    </div>
  </dialog>;
}
