'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { MapContainer, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { getDictionary } from '../i18n';
import { districtLocations } from '../lib/locations';
import { Attribution, MarkerLayer, MapControls, markers, tileUrl, type MapProps } from './MapShared';
import MapGrid from './MapGrid';
import { compactMapWidth, sideLabelPadding } from './map-label-layout';

const allPoints = L.latLngBounds(markers.map(({ coordinates: [lat, lng] }) => L.latLng(lat, lng)));
const fitOptions = { padding: [56, 54], maxZoom: 14, animate: false } satisfies L.FitBoundsOptions;
function fitDistricts(map: L.Map) {
  const padding: L.PointExpression = map.getSize().x < compactMapWidth ? [sideLabelPadding, 54] : fitOptions.padding;
  map.fitBounds(allPoints, { ...fitOptions, padding });
}

// Leaflet listens to native events before React's delegated handlers run.
function isolateFromMap(element: HTMLElement) {
  L.DomEvent.disableClickPropagation(element);
  L.DomEvent.disableScrollPropagation(element);
}

function MapContent(props: MapProps) {
  const {lang} = props;
  const map=useMap();
  const [failed,setFailed]=useState(false);
  const [viewRevision,refresh]=useState(0);
  useMapEvents({move:()=>refresh(seq=>seq+1),zoom:()=>refresh(seq=>seq+1),resize:()=>refresh(seq=>seq+1)});
  // Leaflet mutates its map on pan and zoom. Reproject on those events and
  // retain the label positions between ticks of the junction simulation.
  const projectMarker = useCallback(
    ([lat, lng]: readonly [number, number]) => map.latLngToContainerPoint([lat, lng]),
    [map, viewRevision],
  );
  const bounds=map.getBounds(), size=map.getSize();
  const previousSelection=useRef(props.selected);
  useEffect(()=>{
    if (previousSelection.current===props.selected) return;
    previousSelection.current=props.selected;
    const [lat, lng] = districtLocations[props.selected].coordinates;
    const point = L.latLng(lat, lng);
    if (!map.getBounds().contains(point)) map.panTo(point, { animate: false });
  },[map,props.selected]);
  useEffect(()=>{
    const controls = map.getContainer().querySelectorAll<HTMLElement>('.qt-marker-layer,.qt-controls,.qt-sources,.qt-attribution');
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
    <MarkerLayer {...props} width={size.x} height={size.y} project={projectMarker} />
    <MapControls lang={lang} zoom={value=>map.setZoom(map.getZoom()+value, { animate: false })} reset={()=>fitDistricts(map)} />
    {failed && <small className="qt-tiles-warning" role="status">{getDictionary(lang).map.tilesUnavailable}</small>}
    <Attribution lang={lang}/>
  </>;
}

export default function LeafletEngine(props: MapProps) {
  return <div role="region" aria-label={getDictionary(props.lang).map.map} className="qt-map">
    <MapContainer className="qt-leaflet" bounds={allPoints} boundsOptions={fitOptions}
      minZoom={10} maxZoom={18} zoomSnap={0.125} zoomDelta={1} zoomControl={false}
      attributionControl={false} scrollWheelZoom={false}>
      <MapContent {...props}/>
    </MapContainer>
  </div>;
}
