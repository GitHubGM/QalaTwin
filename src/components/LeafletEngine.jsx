'use client';

import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import L from 'leaflet';
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { getDictionary } from '../i18n';
import { Attribution, DistrictLabel, MapControls, markers, tileUrl } from './MapShared';
import MapGrid from './MapGrid';

const allPoints = L.latLngBounds(markers.map(marker=>marker.coordinates));
const fitOptions = { padding: [56,54], maxZoom:14, animate:false };

// Leaflet listens to native events before React's delegated handlers run.
function isolateFromMap(element) {
  L.DomEvent.disableClickPropagation(element);
  L.DomEvent.disableScrollPropagation(element);
}

function DistrictMarker({ marker, selected, lang, onSelect }) {
  const d = getDictionary(lang);
  const mount = useMemo(()=>document.createElement('span'),[]);
  useEffect(()=>{
    isolateFromMap(mount);
    return ()=>{ L.DomEvent.off(mount); };
  },[mount]);
  const icon = useMemo(()=>L.divIcon({
    className:'qt-leaflet-marker qt-marker-anchor qt-pos-'+marker.districtId+(selected?' qt-active':''),
    html:mount, iconSize:[1,1], iconAnchor:[0,0],
  }),[mount,marker.districtId,selected]);
  return <>
    <Marker position={marker.coordinates} icon={icon} keyboard={false} interactive={false}
      zIndexOffset={selected?1000:0} />
    {createPortal(<button type="button" className={'qt-marker qt-'+marker.risk}
      title={d.districts[marker.districtId]} aria-pressed={selected}
      onClick={e=>{e.stopPropagation();onSelect(marker.districtId);}}
      onMouseDown={e=>e.stopPropagation()} onDoubleClick={e=>e.stopPropagation()}>
      <span className="qt-halo"><i/></span><DistrictLabel marker={marker} lang={lang}/>
    </button>,mount)}
  </>;
}

function MapContent({ selected, onSelect, lang }) {
  const map=useMap();
  const [failed,setFailed]=useState(false);
  const [,refresh]=useState(0);
  useMapEvents({moveend:()=>refresh(seq=>seq+1),resize:()=>refresh(seq=>seq+1)});
  const bounds=map.getBounds(), size=map.getSize();
  useEffect(()=>{
    const controls=map.getContainer().querySelectorAll('.qt-controls,.qt-sources,.qt-attribution');
    controls.forEach(isolateFromMap);
    const observer=new ResizeObserver(()=>{
      map.invalidateSize({pan:false}); map.fitBounds(allPoints,fitOptions);
    });
    observer.observe(map.getContainer());
    return ()=>{
      observer.disconnect();
      controls.forEach(node=>L.DomEvent.off(node));
    };
  },[map]);
  return <>
    <MapGrid width={size.x} height={size.y} west={bounds.getWest()} east={bounds.getEast()}
      north={bounds.getNorth()} south={bounds.getSouth()} project={(lat,lng)=>{
        const p=map.latLngToContainerPoint([lat,lng]);return [p.x,p.y];
      }}/>
    <TileLayer url={tileUrl} maxZoom={19} eventHandlers={{tileerror:()=>setFailed(true),tileload:()=>setFailed(false)}}/>
    {markers.map(marker=><DistrictMarker marker={marker} key={marker.districtId} selected={selected===marker.districtId} lang={lang} onSelect={onSelect}/>)}
    <MapControls lang={lang} zoom={value=>map.setZoom(map.getZoom()+value)} reset={()=>map.fitBounds(allPoints,fitOptions)} />
    {failed && <small className="qt-tiles-warning" role="status">{getDictionary(lang).map.tilesUnavailable}</small>}
    <Attribution lang={lang}/>
  </>;
}

export default function LeafletEngine(props) {
  return <div role="region" aria-label={getDictionary(props.lang).map.map} className="qt-map">
    <MapContainer className="qt-leaflet" bounds={allPoints} boundsOptions={fitOptions}
      minZoom={10} maxZoom={18} zoomSnap={0.125} zoomDelta={1} zoomControl={false}
      attributionControl={false} scrollWheelZoom={false}>
      <MapContent {...props}/>
    </MapContainer>
  </div>;
}
