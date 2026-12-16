import { useState } from 'react';
import type { Zone } from '@findnearpg/shared';
import { inr } from '../format';
import { useSearch } from '../search-state';

const metrics = { count: 'PGs', rent: 'Median rent', beds: 'Free beds' };
type Metric = keyof typeof metrics;

function display(zone: Zone, metric: Metric) {
  const value = zone[metric];
  if (value === null) return 'Limited data';
  if (metric === 'rent') return inr(value);
  return value + (metric === 'beds' ? value === 1 ? ' bed' : ' beds' : value === 1 ? ' PG' : ' PGs');
}

// Keep each anchor at the zone centre. Route labels into separate left and right columns.
function project(zones: Zone[], selected?: string) {
  const points = zones.flatMap(z => z.boundary);
  const north = Math.max(...points.map(p => p.lat));
  const south = Math.min(...points.map(p => p.lat));
  const west = Math.min(...points.map(p => p.lng));
  const east = Math.max(...points.map(p => p.lng));
  const ratio = Math.cos((north + south) * Math.PI / 360);
  const scale = Math.min(38 / ((east - west) * ratio), 74 / (north - south));
  const pins = zones.map((zone, index) => {
    const x = 50 + (zone.boundary.reduce((sum, p) => sum + p.lng, 0) / zone.boundary.length - (east + west) / 2) * ratio * scale;
    const y = 50 - (zone.boundary.reduce((sum, p) => sum + p.lat, 0) / zone.boundary.length - (north + south) / 2) * scale;
    return { zone, index, x, y, side: 0, top: 0 };
  });
  const visible = pins.slice(0, 6);
  const active = pins.find(pin => pin.zone.id === selected);
  if (active && !visible.includes(active)) visible[5] = active;
  visible.sort((a, b) => a.x - b.x);
  const half = Math.ceil(visible.length / 2);
  [visible.slice(0, half), visible.slice(half)].forEach((column, i) => {
    let last = -15;
    column.sort((a, b) => a.y - b.y).forEach((pin, j) => {
      pin.side = i ? 1 : -1;
      pin.top = last = Math.min(86 - (column.length - j - 1) * 26, Math.max(14, last + 26, pin.y));
    });
  });
  return pins;
}

export function ZoneExplorer() {
  const { filters, zones, setFilters, truncated, loading } = useSearch();
  const [metric, setMetric] = useState<Metric>('count');
  const [hover, setHover] = useState('');
  const selected = zones.find(zone => zone.id === filters.cell);
  const choose = (cell?: string) => setFilters({ cell: cell === filters.cell ? undefined : cell, radius: undefined });
  const pins = project(zones, filters.cell);
  const state = (zone: Zone) => ({
    'aria-pressed': filters.cell === zone.id,
    'data-hover': hover === zone.id,
    onMouseEnter: () => setHover(zone.id),
    onMouseLeave: () => setHover(''),
    onClick: () => choose(zone.id),
  });
  return <section className="zone-explorer" aria-label="Explore zones" aria-busy={loading}>
    <div className="ze-head">
      <div><strong>{filters.city}</strong><span>{zones.length} {zones.length === 1 ? 'zone' : 'zones'}</span></div>
      <div className="ze-tabs" role="group" aria-label="Compare zones by">
        {(['count', 'rent', 'beds'] as const).map(key =>
          <button key={key} aria-pressed={key === metric} onClick={() => setMetric(key)}>{metrics[key]}</button>)}
      </div>
    </div>
    <div className="ze-body">
      <div className="ze-map">
        <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">
          {pins.filter(p => p.side).map(p => <path key={p.zone.id}
            d={'M' + p.x + ' ' + p.y + ' L' + (p.side < 0 ? 21 : 79) + ' ' + p.top}
            vectorEffect="non-scaling-stroke" stroke={p.zone.id === filters.cell ? 'var(--accent)' : '#819e95'} />)}
        </svg>
        {pins.map(({ zone, x, y, side, top, index }) =>
          <div key={zone.id} data-active={zone.id === filters.cell || zone.id === hover}>
            <i style={{ left: x + '%', top: y + '%' }} />
            {!!side && <button {...state(zone)} style={{ top: top + '%', left: side < 0 ? '3%' : '68%' }}
              aria-label={'Select ' + zone.area + ', zone ' + (index + 1)}>
              <span>{zone.area}</span><b>{display(zone, metric)}</b>
            </button>}
          </div>)}
        <small>↑ N</small>
      </div>
      <div className="ze-list" role="group" aria-label="All mapped zones">
        {zones.map((zone, i) => <button key={zone.id} {...state(zone)}>
          <span>{i + 1}</span>{zone.area}<b>{display(zone, metric)}</b>
        </button>)}
      </div>
    </div>
    <div className="ze-foot">
      {filters.cell ? <>
        <strong>{selected?.area ?? 'Selected zone'}</strong>
        <div role="group" aria-label="Straight-line distance from zone centre">
          {[undefined, 1, 3, 5, 10].map(radius => <button key={radius ?? 0}
            aria-pressed={filters.radius === radius} onClick={() => setFilters({ radius })}>
            {radius ? radius + ' km' : 'Zone only'}
          </button>)}
        </div>
        <button onClick={() => choose()}>All zones</button>
      </> : <span>Select a zone to see nearby PGs</span>}
    </div>
    {metric === 'rent' && <p>Median monthly rent uses the lowest matching room price at each PG.</p>}
    {zones.some(zone => zone[metric] === null) && <p>Rent and bed totals require at least three PGs per zone.</p>}
    {zones.length > 6 && <p>Six zones are labelled. Select another from the list to locate it.</p>}
    {truncated && <p>Showing the busiest 100 zones. Search a locality to narrow the results.</p>}
  </section>;
}
