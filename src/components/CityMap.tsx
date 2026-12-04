'use client';

import Engine from 'qalatwin-map-engine';
import type { MapProps } from './MapShared';
import './map.css';

export default function CityMap(props: MapProps) {
  return <Engine {...props} />;
}
