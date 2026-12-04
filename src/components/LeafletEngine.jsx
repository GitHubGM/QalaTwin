'use client';

import { useEffect, useState } from 'react';
import L from 'leaflet';
import { MapContainer, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { getDictionary } from '../i18n';
import { Attribution, MarkerLayer, MapControls, markers, tileUrl } from './MapShared';
import MapGrid from './MapGrid';
import { compactMapWidth, sideLabelPadding } from './map-label-layout';

const allPoints = L.latLngBounds(markers.map(marker=>marker.coordinates));
const fitOptions = { padding: [56,54], maxZoom:14, animate:false };
function fitDistricts(map) {
  const padding = map.getSize().x < compactMapWidth ? [sideLabelPadding,54] : fitOptions.padding;
  map.fitBounds(allPoints, { ...fitOptions, padding });
}

// Leaflet listens to native events before React's delegated handlers run.
function isolateFromMap(element) {
  L.DomEvent.disableClickPropagation(element);
  L.DomEvent.disableScrollPropagation(element);
}

function MapContent({ selected, onSelect, lang }) {
  const map=useMap();
  const [failed,setFailed]=useState(false);
  const [,refresh]=useState(0);
  useMapEvents({move:()=>refresh(seq=>seq+1),zoom:()=>refresh(seq=>seq+1),resize:()=>refresh(seq=>seq+1)});
  const bounds=map.getBounds(), size=map.getSize();
  useEffect(()=>{
    const controls=map.getContainer().querySelectorAll('.qt-marker-layer,.qt-controls,.qt-sources,.qt-attribution');
    controls.forEach(isolateFromMap);
    const observer=new ResizeObserver(()=>{
      map.invalidateSize({pan:false}); fitDistricts(map);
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
    <MarkerLayer selected={selected} onSelect={onSelect} lang={lang} width={size.x} height={size.y}
      project={coordinates => map.latLngToContainerPoint(coordinates)} />
    <MapControls lang={lang} zoom={value=>map.setZoom(map.getZoom()+value)} reset={()=>fitDistricts(map)} />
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
