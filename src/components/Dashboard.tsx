'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { calculate, districtIds, getDistrict, headroom, networks, objectTypes, rankDistricts, riskLevel, validateObject, type DistrictId, type Network, type ObjectType, type PlannedObject } from '../lib/calc';
import type { AnalysisResponse } from '../lib/ai-analysis';
import { socialNeeds } from '../lib/social';
import { facilitiesByDistrict } from '../lib/facilities';
import { movePlan, type PlansByDistrict } from '../lib/plans';
import { decodeScenario, encodeScenario, maxSharedObjects } from '../lib/share';
import { formatNumber, getDictionary, languageKey, numberFormatter, resolveLanguage, type Lang } from '../i18n';
import { BrandMark, Icon } from './Icons';
import ScenarioResults, { DataNotice, RiskLabel } from './ScenarioResults';
import MethodDialog from './MethodDialog';
import LanguageSwitch from './LanguageSwitch';
import PrintReport from './PrintReport';
import FacilityCounts from './FacilityCounts';
import NaturalLanguageInput from './NaturalLanguageInput';
import PlanningMap from './PlanningMap';
import type { MapMode, Stage } from '../lib/map-scenario';
import './dashboard.css';
import './theme.css';
import './dark.css';
import './ops.css';
import CityPulse from './CityPulse';
import LoadStatistics from './LoadStatistics';

const emptyPlan: ReadonlyArray<PlannedObject & { id: number }> = [];
type PlanByDistrict = PlansByDistrict<PlannedObject & { id: number }>;
type AnalysisState = { key: string; response?: AnalysisResponse; failed?: boolean };
const peopleLabels = { residential: 'residents', school: 'pupils', mall: 'visitors' } as const;
const housingExample: PlannedObject = { type: 'residential', floors: 12, people: 1200 };
type Theme = 'light' | 'dark';
const themeKey = 'qalatwin.theme';

function matchesHousingExample(object: PlannedObject) {
  return object.type === housingExample.type && object.floors === housingExample.floors && object.people === housingExample.people;
}

function showResults() {
  const section = document.getElementById('scenario-results');
  section?.focus({ preventScroll: true });
  section?.scrollIntoView({
    block: 'start',
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
  });
}

function scenarioUrl(page: string, lang: Lang, hash: string) {
  const url = new URL(page);
  url.searchParams.set('lang', lang);
  url.hash = hash;
  return url.href;
}

export default function Dashboard() {
  const [lang, setLang] = useState<Lang>('kk');
  // The head script in layout.tsx has already set data-theme; this state mirrors it for the button and the 3D map.
  const [theme, setTheme] = useState<Theme>('dark');
  const [selected, setSelected] = useState<DistrictId>('center');
  const [mapMode, setMapMode] = useState<MapMode>('overview');
  const [mapStage, setMapStage] = useState<Stage>('planned');
  const [mapExpanded, setMapExpanded] = useState(false);
  const [type, setType] = useState<ObjectType>('residential');
  const [floors, setFloors] = useState('12');
  const [people, setPeople] = useState('1200');
  const [validated, setValidated] = useState(false);
  const [plans, setPlans] = useState<PlanByDistrict>({});
  const [pageAddress, setPageAddress] = useState('');
  const [linked, setLinked] = useState(false);
  const scrollOnRestore = useRef(false);
  const [analysis, setAnalysis] = useState<AnalysisState>();
  // Finished analyses by plan + language + generation, so switching language back is instant.
  const analysisCache = useRef(new Map<string, AnalysisResponse>());
  const [generation, setGeneration] = useState(0);
  const [showMethod, setShowMethod] = useState(false);
  const nextId = useRef(0);
  const d = getDictionary(lang);
  const district = getDistrict(selected);
  const objects = plans[selected] ?? emptyPlan;
  const totalObjects = Object.values(plans).reduce((total, entries) => total + entries.length, 0);
  const shareUrl = pageAddress && totalObjects <= maxSharedObjects
    ? scenarioUrl(pageAddress, lang, encodeScenario(selected, plans))
    : null;
  const loads = calculate(district, objects);
  const social = socialNeeds(objects);
  const baselinePeak = Math.max(...networks.map(n => loads[n].before));
  const floorNumber = Number(floors);
  const peopleNumber = Number(people);
  const validFloors = Number.isInteger(floorNumber) && floorNumber >= 1 && floorNumber <= 25;
  const validPeople = Number.isInteger(peopleNumber) && peopleNumber >= 1 && peopleNumber <= 10000;
  const remaining = validFloors ? headroom(district, objects, type, floorNumber) : null;
  const requestBody = JSON.stringify({districtId:selected,objects:objects.map(({type,floors,people}) => ({type,floors,people})),lang});
  const analysisKey = requestBody + ':' + generation;
  const exampleInPlan = plans.center?.some(matchesHousingExample);
  const active = analysis?.key === analysisKey ? analysis : undefined;
  const status = active?.response ? 'ready' : active?.failed ? 'error' : 'loading';
  const fmt = numberFormatter(lang);
  const int = numberFormatter(lang,0);
  const pct = (value: number) => fmt.format(value) + d.common.percent;

  useEffect(() => {
    let saved = null;
    try { saved = localStorage.getItem(languageKey); } catch {}
    setLang(resolveLanguage(window.location.search,saved));

    function restoreScenario() {
      const url = new URL(window.location.href);
      const districtParam = new URLSearchParams(url.hash.slice(1)).get('d');
      const shared = decodeScenario(url.hash);
      setPageAddress(url.href);
      if (!districtIds.some(id => id === districtParam) && !Object.keys(shared.plans).length) {
        setLinked(false);
        return;
      }
      const restored: PlanByDistrict = {};
      for (const id of districtIds) {
        const entries = shared.plans[id];
        if (entries?.length) restored[id] = entries.map(entry => ({ ...entry, id: ++nextId.current }));
      }
      scrollOnRestore.current = Object.keys(restored).length > 0;
      setSelected(shared.selected);
      setPlans(restored);
      setLinked(true);
    }
    restoreScenario();
    window.addEventListener('hashchange', restoreScenario);
    return () => window.removeEventListener('hashchange', restoreScenario);
  }, []);
  useEffect(() => {
    if (!scrollOnRestore.current || !totalObjects) return;
    scrollOnRestore.current = false;
    showResults();
  }, [plans, totalObjects]);
  useEffect(() => {
    if (!linked) return;
    const url = new URL(window.location.href);
    if (!shareUrl) url.hash = '';
    const address = shareUrl ?? url.href;
    if (address !== window.location.href) window.history.replaceState(window.history.state, '', address);
  }, [linked, shareUrl]);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = getDictionary(lang).page.title;
  }, [lang]);
  useEffect(() => {
    if (!objects.length) return;
    const cached = analysisCache.current.get(analysisKey);
    if (cached) {
      setAnalysis({ key: analysisKey, response: cached });
      return;
    }
    const abort = new AbortController();
    async function analyze() {
      try {
        const response = await fetch('/api/analysis',{method:'POST',headers:{'Content-Type':'application/json'},body:requestBody,signal:abort.signal});
        if (!response.ok) throw new Error('analysis');
        const result = await response.json() as AnalysisResponse;
        analysisCache.current.set(analysisKey, result);
        if (!abort.signal.aborted) setAnalysis({key:analysisKey,response:result});
      } catch {
        if (!abort.signal.aborted) setAnalysis({key:analysisKey,failed:true});
      }
    }
    void analyze();
    return () => abort.abort();
  }, [analysisKey,requestBody,objects.length]);

  useEffect(() => {
    setTheme(document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');
  }, []);
  function toggleTheme() {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem(themeKey, next); } catch {}
    const url = new URL(window.location.href);
    if (url.searchParams.has('theme')) {
      url.searchParams.set('theme', next);
      window.history.replaceState(window.history.state, '', url);
    }
  }
  function selectLang(next: Lang) {
    setLang(next);
    try { localStorage.setItem(languageKey,next); } catch {}
    const url = new URL(window.location.href);
    if (url.searchParams.has('lang')) {
      url.searchParams.set('lang',next);
      window.history.replaceState(window.history.state,'',url);
    }
  }
  function addObject(event: FormEvent) {
    event.preventDefault();
    setValidated(true);
    const proposal = {type, floors:floorNumber, people:peopleNumber};
    if (!validateObject(proposal)) {
      document.getElementById(validFloors ? 'people' : 'floors')?.focus();
      return;
    }
    const item = {...proposal,id:++nextId.current};
    setPlans(old => ({...old,[selected]:[...(old[selected] ?? []),item]}));
    setValidated(false);
    requestAnimationFrame(showResults);
  }
  function runHousingExample() {
    const item = { ...housingExample, id: ++nextId.current };
    setPlans(previous => {
      const centerPlan = previous.center ?? [];
      return centerPlan.some(matchesHousingExample) ? previous : { ...previous, center: [...centerPlan, item] };
    });
    applyParsed(housingExample, 'center');
    requestAnimationFrame(showResults);
  }
  function applyParsed(object: Partial<PlannedObject>, districtId?: DistrictId) {
    if (districtId) setSelected(districtId);
    if (object.type) setType(object.type);
    if (object.floors !== undefined) setFloors(String(object.floors));
    if (object.people !== undefined) setPeople(String(object.people));
    setValidated(false);
  }
  function inspectNetwork(network: Network) {
    setMapMode(network === 'transport' ? 'traffic' : network);
    setMapStage('planned');
    requestAnimationFrame(() => {
      document.getElementById('map-heading')?.focus({ preventScroll: true });
      document.getElementById('planning-map')?.scrollIntoView({ block: 'start' });
    });
  }
  const ranked = objects.length ? rankDistricts(objects) : [];
  const bestDistrict = ranked[0]?.districtId;
  const bestHasPlan = Boolean(bestDistrict && plans[bestDistrict]?.length);
  function visitBestDistrict() {
    if (!bestDistrict || bestDistrict === selected) return;
    if (!bestHasPlan) {
      setPlans(current => movePlan(current, selected, bestDistrict));
      setMapStage('planned');
    }
    setSelected(bestDistrict);
    showResults();
  }
  return <div className="qt-app">
    <header className="topbar"><div className="qt-container masthead">
      <div className="brand"><BrandMark/><span>{d.brand.name}</span><i/><small>{d.brand.tagline}</small></div>
      <div className="header-tools"><span className="location"><Icon name="pin" size={16}/>{d.page.location}</span>
        <button type="button" className="theme-toggle" onClick={toggleTheme}
          title={theme === 'dark' ? d.theme.toLight : d.theme.toDark} aria-label={theme === 'dark' ? d.theme.toLight : d.theme.toDark}>
          <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={17}/>
        </button>
        <LanguageSwitch lang={lang} onChange={selectLang}/>
      </div>
    </div></header>
    <main className="qt-container workspace">
      <section className="hero"><div><h1>{d.page.heading}</h1><p>{d.page.description}</p><DataNotice d={d}/></div>
        <div className="hero-actions"><button className="qt-secondary" type="button" onClick={() => setShowMethod(true)}><Icon name="book" size={17}/>{d.method.heading}</button>
          <button className="qt-secondary print-button" type="button" title={d.page.print} aria-label={d.page.print} onClick={()=>window.print()}><Icon name="print" size={18}/></button>
        </div>
      </section>
      <div className="example-strip">
        <div className="example-copy"><span className="square-icon"><Icon name="residential" size={20}/></span>
          <div><strong>{d.example.heading}</strong><p>{d.example.description}</p></div>
        </div>
        <button className="qt-secondary" type="button" onClick={runHousingExample}>
          {exampleInPlan ? d.example.view : plans.center?.length ? d.example.add : d.example.run}<Icon name="arrow" size={16}/>
        </button>
      </div>
      <div className={'planning-grid' + (mapExpanded ? ' planning-grid-expanded' : '')}>
        <div className="map-column">
          <PlanningMap lang={lang} theme={theme} selected={selected} onSelect={setSelected} plans={plans}
            mode={mapMode} stage={mapStage} expanded={mapExpanded} onModeChange={setMapMode}
            onStageChange={setMapStage} onExpand={() => setMapExpanded(value => !value)}/>
          <CityPulse lang={lang} plans={plans} selected={selected}/>
        </div>
        <aside className="qt-panel scenario-panel" aria-labelledby="form-heading">
          <div className="form-heading"><div className="panel-line"><span className="square-icon"><Icon name="layers" size={20}/></span><h2 id="form-heading">{d.form.heading}</h2></div><p>{d.form.description}</p></div>
          <div className="scenario-body">
          <form onSubmit={addObject} noValidate>
            <label className="field-label" htmlFor="district">{d.common.district}</label>
            <div className="district-select"><Icon name="pin" size={17}/><select id="district" value={selected} onChange={e=>setSelected(e.target.value as DistrictId)}>{districtIds.map(id => <option key={id} value={id}>{d.districts[id]}</option>)}</select><Icon name="down" size={16}/></div>
            <fieldset className="type-group"><legend className="field-label">{d.form.type}</legend><div className="type-options">{objectTypes.map(t => <label key={t} className={'type-tile' + (type === t ? ' is-selected' : '')}>
              <input type="radio" name="objectType" value={t} checked={t === type} onChange={() => setType(t)}/><Icon name={t} size={23}/><span>{d.types[t]}</span>
            </label>)}</div></fieldset>
            <div className="numeric-grid"><div><label className="field-label" htmlFor="floors">{d.form.floors}</label>
              <div className="numeric-control"><input type="number" inputMode="numeric" step="1" min="1" max="25" id="floors" value={floors} aria-invalid={validated&&!validFloors} aria-describedby={validated&&!validFloors ? 'floors-error' : undefined} onChange={e=>setFloors(e.target.value)}/><Icon name="layers" size={16}/></div>
              {validated && !validFloors && <small id="floors-error" className="invalid-field">{d.form.invalidFloors}</small>}</div>
              <div><label className="field-label" htmlFor="people">{d.form.people}</label><div className="numeric-control"><input type="number" inputMode="numeric" step="1" min="1" max="10000" id="people" value={people} aria-invalid={validated&&!validPeople} aria-describedby={validated&&!validPeople ? 'people-error' : 'people-help'} onChange={e=>setPeople(e.target.value)}/><Icon name="person" size={16}/></div>
              <small id="people-help" className="field-help">{d.form[peopleLabels[type]]}</small>
              {validated && !validPeople && <small id="people-error" className="invalid-field">{d.form.invalidPeople}</small>}</div>
            </div>
            <button className="calculate-button" type="submit"><Icon name="chart" size={18}/>{d.form.calculate}<Icon name="arrow" size={18}/></button>
          </form>
          <NaturalLanguageInput lang={lang} onParsed={applyParsed}/>
          {objects.length === 0 && remaining !== null && <div className="headroom-mini"><Icon name="person" size={17}/><span>{d.results.headroom}</span><b>{int.format(remaining)}</b></div>}
          {objects.length > 0 && <section className="plan-list" aria-label={d.plan.heading}><div className="plan-list-heading"><h3>{d.plan.objects}</h3><span>{int.format(objects.length)}</span></div>
            <ul>{objects.map(item=><li key={item.id}><Icon name={item.type} size={18}/><div><b>{d.types[item.type]}</b><small>{d.plan.floors} {int.format(item.floors)} · {d.plan.people} {int.format(item.people)}</small></div>
              <button type="button" className="icon-button" aria-label={d.plan.remove + ' · '+ d.types[item.type]} onClick={()=>setPlans(old=>({...old,[selected]:(old[selected]??[]).filter(o=>o.id!==item.id)}))}><Icon name="close" size={15}/></button>
            </li>)}</ul></section>}
          </div>
        </aside>
      </div>
      <div className="ops-below">
        <section className="district-overview" aria-labelledby="current-heading">
          <div className="overview-heading"><div><span className="eyebrow"><Icon name="pin" size={13}/>{d.districts[selected]}</span><h2 id="current-heading">{d.inspector.subtitle}</h2></div><span className="overview-peak">{d.inspector.peak}<strong>{pct(baselinePeak)}</strong></span></div>
          <div className="network-cards">{networks.map(n => {
            const risk = riskLevel(loads[n].before);
            const quantity = formatNumber(lang,{maximumFractionDigits:2});
            return <article key={n} className={'network-card risk-' + risk}><div className="network-name"><span className={'network-icon n-' + n}><Icon name={n} size={17}/></span><h3>{d.networks[n]}</h3></div>
              <div className="network-value">{fmt.format(loads[n].before)}<small>{d.common.percent}</small></div><div className="load-track"><i style={{width:Math.min(100,loads[n].before)+'%'}}/></div>
              <div className="network-bottom"><RiskLabel d={d} risk={risk}/><span title={d.common.current+' / '+d.common.capacity}>{quantity.format(loads[n].current)} / {quantity.format(loads[n].capacity)} {d.units[n]}</span></div>
            </article>;
          })}</div>
          <FacilityCounts lang={lang} scope="district" counts={facilitiesByDistrict[selected]}/>
        </section>
        <LoadStatistics lang={lang} districtId={selected} objects={objects}/>
      </div>
      {totalObjects > 0 && <ScenarioResults lang={lang} district={selected} loads={loads} social={social} ranked={ranked} bestHasPlan={bestHasPlan} onVisitBest={visitBestDistrict} remaining={remaining} report={active?.response} aiStatus={status} regenerate={()=>setGeneration(v=>v+1)} onInspectNetwork={inspectNetwork} shareUrl={shareUrl} onShare={()=>setLinked(true)}/>}
    </main>
    {showMethod && <MethodDialog lang={lang} onLanguage={selectLang} onClose={()=>setShowMethod(false)}/>}
    <PrintReport lang={lang} district={selected} objects={objects} loads={loads} social={social} best={ranked[0]} analysis={active?.response} analysisFailed={status === 'error'}/>
  </div>;
}
