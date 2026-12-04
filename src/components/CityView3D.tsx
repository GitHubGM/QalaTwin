'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { getDictionary } from '../i18n';
import { calculate, getDistrict, networks, projectDistrict, type DistrictId, type PlannedObject, type Risk } from '../lib/calc';
import { districtLocations } from '../lib/locations';
import { planSites, siteFocus } from '../lib/build-sites';
import { constructionParts, durationsMs, type PartFeature } from '../lib/construction';
import type { PlansByDistrict } from '../lib/network-layers';
import { Attribution, MarkerLayer, MapControls, markers, type MapProps } from './MapShared';
import './map.css';

// 3D map engine. It renders the same marker layer as the 2D engines (districts, labels, pipes, feeders,
// junctions, timeline), projected through MapLibre's pitched camera. MapLibre GL and the OpenFreeMap
// vector style load from public CDNs only when the 3D view is opened.
const maplibreVersion = '5.24.1';
const maplibreBase = `https://cdn.jsdelivr.net/npm/maplibre-gl@${maplibreVersion}/dist/`;
const styleUrl = 'https://tiles.openfreemap.org/styles/liberty';
const riskColors: Record<Risk, string> = { normal: '#2fbf8a', high: '#f2a93b', critical: '#ff5a4e' };
const cityPitch = 52;
const cityBearing = -18;
const districtZoom = 15.4;

type LngLat = [number, number];
type MapInstance = {
  on: (event: string, handler: (event?: unknown) => void) => void;
  once: (event: string, handler: () => void) => void;
  getStyle: () => { layers: { id: string; type: string }[] };
  getSource: (id: string) => { setData: (data: unknown) => void } | undefined;
  addSource: (id: string, source: unknown) => void;
  addLayer: (layer: unknown) => void;
  setPaintProperty: (layer: string, property: string, value: unknown) => void;
  setLayoutProperty: (layer: string, property: string, value: unknown) => void;
  project: (lngLat: LngLat) => { x: number; y: number };
  cameraForBounds: (bounds: [LngLat, LngLat], options: unknown) => { center: unknown; zoom: number } | undefined;
  jumpTo: (options: unknown) => void;
  easeTo: (options: unknown) => void;
  panBy: (offset: [number, number], options: unknown) => void;
  getCenter: () => unknown;
  getZoom: () => number;
  getPitch: () => number;
  getBearing: () => number;
  resize: () => void;
  remove: () => void;
};
type MapLibre = { Map: new (options: Record<string, unknown>) => MapInstance };

let loader: Promise<MapLibre> | undefined;
function loadMapLibre(): Promise<MapLibre> {
  const w = window as unknown as { maplibregl?: MapLibre };
  if (w.maplibregl) return Promise.resolve(w.maplibregl);
  loader ??= new Promise((resolve, reject) => {
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = maplibreBase + 'maplibre-gl.css';
    document.head.appendChild(css);
    const script = document.createElement('script');
    script.src = maplibreBase + 'maplibre-gl.js';
    script.onload = () => w.maplibregl ? resolve(w.maplibregl) : reject(new Error('maplibre'));
    script.onerror = () => { loader = undefined; reject(new Error('maplibre')); };
    document.head.appendChild(script);
  });
  return loader;
}

const lats = markers.map(m => m.coordinates[0]);
const lngs = markers.map(m => m.coordinates[1]);
const districtBounds: [LngLat, LngLat] = [[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]];

/** Recolours the light OpenFreeMap style to match the app's dark map and hides points of interest. */
function darken(map: MapInstance) {
  for (const { id, type } of map.getStyle().layers) {
    try {
      if (type === 'background') map.setPaintProperty(id, 'background-color', '#0d1a17');
      else if (type === 'fill') {
        map.setPaintProperty(id, 'fill-color', /water/.test(id) ? '#15323b'
          : /park|grass|wood|forest|scrub|green|cemetery|pitch/.test(id) ? '#12271f' : '#13221e');
      } else if (type === 'line') {
        map.setPaintProperty(id, 'line-color', /water|river|canal|stream/.test(id) ? '#1d4a57'
          : /motorway|trunk|primary/.test(id) ? '#4b6159' : /rail/.test(id) ? '#3a4a45' : '#2c3d38');
      } else if (type === 'fill-extrusion') {
        map.setPaintProperty(id, 'fill-extrusion-color', '#3a4a45');
        map.setPaintProperty(id, 'fill-extrusion-opacity', 0.9);
      } else if (type === 'symbol') {
        if (/poi|transit|aeroway|housenumber|airport/.test(id)) map.setLayoutProperty(id, 'visibility', 'none');
        else {
          map.setPaintProperty(id, 'text-color', '#9dbdb0');
          map.setPaintProperty(id, 'text-halo-color', '#0d1a17');
        }
      }
    } catch {
      // Some layers lack a property; the rest of the style still applies.
    }
  }
}

/** Stable key for one planned object, so a newly added building starts its own construction. */
const objectKey = (id: DistrictId, index: number, object: PlannedObject) =>
  `${id}:${index}:${object.type}:${object.floors}`;

const metresPerLat = 111_320;
const metresPerLon = (lat: number) => metresPerLat * Math.cos(lat * Math.PI / 180);

/** Camera target that keeps a district point and its planned buildings in view. */
function districtCamera(id: DistrictId, plans: PlansByDistrict) {
  const [lat, lng] = districtLocations[id].coordinates;
  const objects = plans[id];
  if (!objects?.length) return { center: [lng, lat] as [number, number], zoom: districtZoom };
  const focus = siteFocus(planSites(id, objects));
  return {
    center: [lng + focus.x / metresPerLon(lat), lat + focus.y / metresPerLat] as [number, number],
    // About 220 m around the centre fits at the district zoom; zoom out for buildings further away.
    zoom: districtZoom - Math.max(0, Math.log2(focus.radius / 220)),
  };
}

/**
 * Planned objects on free plots near each district point (src/lib/build-sites.ts), coloured by that district's risk once finished.
 * `progressOf` gives construction progress (0–1) per object; the animation lives in src/lib/construction.ts.
 */
function planBuildings(plans: PlansByDistrict, year: number, progressOf: (key: string, type: PlannedObject['type']) => number) {
  const features: PartFeature[] = [];
  for (const [id, objects] of Object.entries(plans) as [DistrictId, readonly PlannedObject[] | undefined][]) {
    if (!objects?.length) continue;
    const loads = calculate(projectDistrict(getDistrict(id), year), objects);
    const risk = networks.reduce<Risk>((worst, n) =>
      loads[n].risk === 'critical' || (loads[n].risk === 'high' && worst === 'normal') ? loads[n].risk : worst, 'normal');
    const [lat, lon] = districtLocations[id].coordinates;
    const sites = planSites(id, objects);
    objects.forEach((object, index) => {
      const site = sites[index];
      const origin = [lon + site.x / metresPerLon(lat), lat + site.y / metresPerLat] as const;
      features.push(...constructionParts(object.type, object.floors, origin,
        progressOf(objectKey(id, index, object), object.type), riskColors[risk], site.turned));
    });
  }
  return { type: 'FeatureCollection', features };
}

export default function CityView3D(props: MapProps & { onExit?: () => void; dark?: boolean }) {
  const { lang, selected, plans, year = 0, onExit, dark = true } = props;
  const d = getDictionary(lang);
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const map = useRef<MapInstance | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const firstSelection = useRef(selected);

  // Fits all districts under the pitched camera: fit top-down, tilt, then re-centre the projected points.
  const fitCity = useCallback((animate: boolean) => {
    const instance = map.current;
    const element = canvas.current;
    if (!instance || !element) return;
    const before = { center: instance.getCenter(), zoom: instance.getZoom(), pitch: instance.getPitch(), bearing: instance.getBearing() };
    instance.jumpTo({ pitch: 0, bearing: 0 });
    const camera = instance.cameraForBounds(districtBounds, {
      padding: { top: 80, bottom: 80, left: 100, right: 100 }, bearing: cityBearing,
    });
    if (!camera) return void instance.jumpTo(before);
    instance.jumpTo({ center: camera.center, zoom: camera.zoom, pitch: cityPitch, bearing: cityBearing });
    const points = markers.map(({ coordinates: [lat, lng] }) => instance.project([lng, lat]));
    const xs = points.map(p => p.x), ys = points.map(p => p.y);
    instance.panBy([(Math.min(...xs) + Math.max(...xs) - element.clientWidth) / 2,
      (Math.min(...ys) + Math.max(...ys) - element.clientHeight) / 2 - 10], { duration: 0 });
    if (!animate) return;
    const target = { center: instance.getCenter(), zoom: instance.getZoom(), pitch: cityPitch, bearing: cityBearing };
    instance.jumpTo(before);
    instance.easeTo({ ...target, duration: 900 });
  }, []);

  useEffect(() => {
    let cancelled = false;
    let frame = 0;
    loadMapLibre().then(maplibregl => {
      if (cancelled || !canvas.current) return;
      const [lat, lng] = districtLocations[selected].coordinates;
      const instance = new maplibregl.Map({
        container: canvas.current, style: styleUrl, center: [lng, lat], zoom: 12.5, pitch: cityPitch,
        bearing: cityBearing, maxPitch: 75, antialias: true, attributionControl: { compact: false },
      });
      map.current = instance;
      const refresh = () => {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => setRevision(value => value + 1));
      };
      instance.on('move', refresh);
      instance.on('resize', refresh);
      instance.on('error', () => { if (!cancelled) setState(current => current === 'loading' ? 'error' : current); });
      instance.once('load', () => {
        if (cancelled) return;
        // The light theme keeps OpenFreeMap's own light style; the map is re-created when the theme changes.
        if (dark) darken(instance);
        instance.addSource('qalatwin-plan', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
        // Two layers because opacity is per layer: the building itself and the yellow site work
        // (fence, storey frame, cranes).
        const parts = (list: string[]) => ['in', ['get', 'part'], ['literal', list]];
        const extrusion = { 'fill-extrusion-color': ['get', 'color'], 'fill-extrusion-height': ['get', 'height'], 'fill-extrusion-base': ['get', 'base'] };
        instance.addLayer({ id: 'qalatwin-plan', type: 'fill-extrusion', source: 'qalatwin-plan', filter: parts(['foundation', 'solid', 'roof']),
          paint: { ...extrusion, 'fill-extrusion-opacity': 0.96 } });
        instance.addLayer({ id: 'qalatwin-plan-work', type: 'fill-extrusion', source: 'qalatwin-plan', filter: parts(['fence', 'frame', 'crane']),
          paint: { ...extrusion, 'fill-extrusion-opacity': 0.92 } });
        // Open on the selected district when it has a plan, so the new building is in view; otherwise the whole city.
        if (plans[selected]?.length) {
          instance.jumpTo({ ...districtCamera(selected, plans), pitch: 60, bearing: -28 });
        } else fitCity(false);
        setState('ready');
        refresh();
      });
    }).catch(() => { if (!cancelled) setState('error'); });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      map.current?.remove();
      map.current = null;
    };
    // The map is created once per opening of the 3D view.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Construction start time per planned object. A building added while the 3D view is open is built
  // in front of the viewer; buildings already in the plan are built one after another when it opens.
  const startedAt = useRef(new Map<string, number>());
  useEffect(() => {
    if (state !== 'ready') return;
    const instance = map.current;
    if (!instance) return;
    const now = performance.now();
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const current = new Set<string>();
    let queued = 0;
    for (const [id, objects] of Object.entries(plans) as [DistrictId, readonly PlannedObject[] | undefined][]) {
      objects?.forEach((object, index) => {
        const key = objectKey(id, index, object);
        current.add(key);
        if (!startedAt.current.has(key)) startedAt.current.set(key, still ? -Infinity : now + 400 + queued++ * 700);
      });
    }
    for (const key of [...startedAt.current.keys()]) if (!current.has(key)) startedAt.current.delete(key);

    let frame = 0;
    const draw = () => {
      const time = performance.now();
      let building = false;
      const progressOf = (key: string, type: PlannedObject['type']) => {
        const value = Math.max(0, (time - (startedAt.current.get(key) ?? -Infinity)) / durationsMs[type]);
        if (value < 1) building = true;
        return Math.min(1, value);
      };
      instance.getSource('qalatwin-plan')?.setData(planBuildings(plans, year, progressOf));
      if (building) frame = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [plans, year, state]);

  useEffect(() => {
    if (state !== 'ready' || firstSelection.current === selected) return;
    firstSelection.current = selected;
    const camera = districtCamera(selected, plans);
    map.current?.easeTo({ center: camera.center, zoom: Math.max(map.current.getZoom(), camera.zoom - 0.6), pitch: 60, duration: 1200 });
    // Only a new selection moves the camera; plan changes alone do not.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, state]);

  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      setSize({ width: entry.contentRect.width, height: entry.contentRect.height });
      map.current?.resize();
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const projectMarker = useCallback(([lat, lng]: readonly [number, number]) => {
    const point = map.current?.project([lng, lat]);
    return point ? { x: point.x, y: point.y } : { x: -1, y: -1 };
    // `revision` changes on every camera move, which re-projects the overlay.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revision, state]);

  return <div className="qt-map qt-maplibre" role="region" aria-label={d.view3d.mapLabel} ref={root}>
    <div ref={canvas} className="map3d-canvas"/>
    {state === 'ready' && size.width > 0 &&
      <MarkerLayer {...props} width={size.width} height={size.height} project={projectMarker}/>}
    {state === 'ready' && <MapControls lang={lang}
      zoom={delta => map.current?.easeTo({ zoom: map.current.getZoom() + delta, duration: 300 })}
      reset={() => fitCity(true)}
      rotate={() => map.current?.easeTo({ bearing: map.current.getBearing() - 45, duration: 700 })}/>}
    {state !== 'ready' && <div className="map3d-status" role="status">
      <p>{state === 'loading' ? d.view3d.loading : d.view3d.error}</p>
      {state === 'error' && onExit && <button type="button" className="qt-secondary" onClick={onExit}>{d.view3d.back}</button>}
    </div>}
    <Attribution lang={lang}/>
  </div>;
}
