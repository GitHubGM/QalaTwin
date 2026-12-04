'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { getDictionary } from '../i18n';
import { districtLocations } from '../lib/locations';
import { Attribution, MarkerLayer, MapControls, markers, tileUrl, type MapProps } from './MapShared';
import MapGrid from './MapGrid';
import { compactMapWidth, sideLabelPadding } from './map-label-layout';

const tileSize = 256;
const minZoom = 10;
const maxZoom = 18;
type Point = { x: number; y: number };
type View = Point & { zoom: number };
type Size = { width: number; height: number };

// Web Mercator world coordinates at zoom zero. OSM tiles use this same projection.
function project(lat: number, lng: number): Point {
  const phi = lat * Math.PI / 180;
  return { x: tileSize * (lng + 180) / 360, y: tileSize * (1 - Math.asinh(Math.tan(phi)) / Math.PI) / 2 };
}
function latitude(worldY: number) { return Math.atan(Math.sinh(Math.PI*(1-2*worldY/tileSize)))*180/Math.PI; }
function longitude(worldX: number) { return worldX*360/tileSize-180; }
const points = markers.map(marker=>({ ...marker, point: project(marker.coordinates[0],marker.coordinates[1]) }));
const xValues = points.map(p=>p.point.x), yValues = points.map(p=>p.point.y);
const bounds = { west: Math.min(...xValues), east: Math.max(...xValues), top: Math.min(...yValues), bottom: Math.max(...yValues) };
function fitted(size: Size): View {
  const horizontalPadding = size.width < compactMapWidth ? 2 * sideLabelPadding : 110;
  const scale = Math.min(Math.max(80,size.width-horizontalPadding)/(bounds.east-bounds.west), Math.max(120,size.height-108)/(bounds.bottom-bounds.top));
  return { x:(bounds.east+bounds.west)/2, y:(bounds.bottom+bounds.top)/2, zoom:Math.min(14,Math.max(minZoom,Math.log2(scale))) };
}

function backgroundTiles(view: View, size: Size) {
  const z = Math.round(view.zoom);
  const zoomScale = 2**view.zoom, edge = tileSize*2**(view.zoom-z);
  const left = view.x*zoomScale-size.width/2, top = view.y*zoomScale-size.height/2;
  const tiles = [];
  for (let y=Math.floor(top/edge); y<=Math.floor((top+size.height)/edge); y++) {
    for (let x=Math.floor(left/edge); x<=Math.floor((left+size.width)/edge); x++) {
      tiles.push({ url: tileUrl.replace('{z}',String(z)).replace('{x}',String(x)).replace('{y}',String(y)),
        left:x*edge-left, top:y*edge-top, edge:edge+0.5 });
    }
  }
  return tiles;
}

export default function TileEngine(props: MapProps) {
  const {lang} = props;
  const d = getDictionary(lang);
  const el = useRef<HTMLDivElement>(null);
  const [size,setSize] = useState<Size>({width:0,height:0});
  const [view,setView] = useState<View|null>(null);
  const [tilesFailed,setTilesFailed] = useState(false);
  const previousSelection = useRef(props.selected);
  const drag = useRef<(Point & { id: number; start: View })|null>(null);
  const visible = view ?? fitted(size);
  const scale = 2**visible.zoom;
  const projectMarker = useCallback((coordinates: readonly [number, number]) => {
    const p = project(...coordinates);
    return { x: size.width / 2 + (p.x - visible.x) * scale, y: size.height / 2 + (p.y - visible.y) * scale };
  }, [size.width, size.height, visible.x, visible.y, scale]);
  useEffect(() => {
    if (!size.width || previousSelection.current === props.selected) return;
    previousSelection.current = props.selected;
    const coordinates = districtLocations[props.selected].coordinates;
    const point = projectMarker(coordinates);
    if (point.x < 0 || point.x > size.width || point.y < 0 || point.y > size.height) {
      setView({ ...project(coordinates[0], coordinates[1]), zoom: visible.zoom });
    }
  }, [props.selected, projectMarker, size, visible.zoom]);
  const zoom = (delta: number) => setView(v=>{ const current = v ?? fitted(size); return { ...current, zoom:Math.min(maxZoom,Math.max(minZoom,current.zoom+delta)) }; });
  useEffect(()=>{
    const container = el.current;
    if (!container) return;
    const observer = new ResizeObserver(([entry])=>setSize({width:entry.contentRect.width,height:entry.contentRect.height}));
    observer.observe(container);
    return ()=>observer.disconnect();
  },[]);
  return <div className="qt-map qt-grid-engine" role="region" aria-label={d.map.map} ref={el}
    onPointerDown={e=>{
      if (e.button!==0 || (e.target as Element).closest('button,a,details,[data-map-hit]')) return;
      drag.current = {x:e.clientX,y:e.clientY,id:e.pointerId,start:visible};
      e.currentTarget.setPointerCapture(e.pointerId);
    }}
    onPointerMove={e=>{
      if (!drag.current || drag.current.id!==e.pointerId) return;
      const { x,y,start }=drag.current;
      setView({...start,x:start.x-(e.clientX-x)/2**start.zoom,y:start.y-(e.clientY-y)/2**start.zoom});
    }}
    onPointerUp={()=>{drag.current=null;}} onPointerCancel={()=>{drag.current=null;}}
    onDoubleClick={e=>{ if (!(e.target as Element).closest('button,a,details,[data-map-hit]')) zoom(1); }}>
    {size.width>0 && <>
      <MapGrid width={size.width} height={size.height} west={longitude(visible.x-size.width/(2*scale))}
        east={longitude(visible.x+size.width/(2*scale))} north={latitude(visible.y-size.height/(2*scale))}
        south={latitude(visible.y+size.height/(2*scale))}
        project={(lat,lng)=>{const p=project(lat,lng);return [size.width/2+(p.x-visible.x)*scale,size.height/2+(p.y-visible.y)*scale];}}/>
      <div className="qt-tiles" aria-hidden="true">{backgroundTiles(visible,size).map(t=>
        <img key={t.url} src={t.url} alt="" draggable={false}
          style={{left:t.left,top:t.top,width:t.edge,height:t.edge}}
          onError={e=>{e.currentTarget.style.visibility='hidden';setTilesFailed(true);}}
          onLoad={e=>{e.currentTarget.style.visibility='visible';setTilesFailed(false);}}/>)}</div>
      <MarkerLayer {...props} width={size.width} height={size.height} project={projectMarker} />
    </>}
    <MapControls lang={lang} zoom={zoom} reset={()=>setView(null)}/>
    {tilesFailed && <small className="qt-tiles-warning" role="status">{d.map.tilesUnavailable}</small>}
    <Attribution lang={lang}/>
  </div>;
}
