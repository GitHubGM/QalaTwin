type GridProps = {
  width: number;
  height: number;
  west: number;
  east: number;
  north: number;
  south: number;
  project: (lat: number, lng: number) => [number, number];
};

function ticks(low: number, high: number, pixels: number) {
  const target = (high-low)*82/Math.max(pixels,1);
  if (!Number.isFinite(target) || target<=0) return [];
  const scale = 10**Math.floor(Math.log10(target));
  const step = ([1,2,5,10].find(n=>n*scale>=target) ?? 10)*scale;
  const result = [];
  for (let n=Math.ceil(low/step); n<=Math.floor(high/step);n++) {
    const value = n*step;
    result.push({ value, label:value.toFixed(Math.max(0,-Math.floor(Math.log10(step))))+'°' });
  }
  return result;
}

// Kept underneath the street tiles so a lost connection still leaves a georeferenced map.
export default function MapGrid({ width,height,west,east,north,south,project }: GridProps) {
  if (!width || !height) return null;
  return <svg className="qt-graticule" width={width} height={height} aria-hidden="true" focusable="false">
    {ticks(west,east,width).map(t=>{
      const [x]=project(north,t.value);
      return <g key={t.value}><path d={`M ${x} 0 V ${height}`}/><text x={x+4} y={height-8}>{t.label}</text></g>;
    })}
    {ticks(south,north,height).map(t=>{
      const [,y]=project(t.value,west);
      return <g key={t.value}><path d={`M 0 ${y} H ${width}`}/><text x={4} y={y-4}>{t.label}</text></g>;
    })}
  </svg>;
}
