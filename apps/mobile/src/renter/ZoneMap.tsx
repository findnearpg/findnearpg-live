import { ZoneExplorer } from './ZoneExplorer';
import MapIcon from 'lucide-react-native/icons/map';
import { useState } from 'react';
import { Platform, View } from 'react-native';
import Svg, { G, Polygon, Text as Label } from 'react-native-svg';
import type { Zone } from '@findnearpg/shared';
import { inr } from '../format';
import { useSearch } from '../search-state';
import { colors, space } from '../theme';
import { AppText, Button, Card, Chip } from '../ui';

const layers = { count: 'PGs', rent: 'Median rent', beds: 'Free beds' };
type Layer = keyof typeof layers;
const row = { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs } as const;

function Grid({ zones, selected, layer, choose }: {
  zones: Zone[]; selected?: string; layer: Layer; choose: (id: string) => void;
}) {
  const points = zones.flatMap(zone => zone.boundary);
  const north = Math.max(...points.map(p => p.lat));
  const south = Math.min(...points.map(p => p.lat));
  const west = Math.min(...points.map(p => p.lng));
  const east = Math.max(...points.map(p => p.lng));
  const ratio = Math.cos((north + south) * Math.PI / 360);
  const scale = Math.min(380 / ((east - west) * ratio), 224 / (north - south));
  const max = Math.max(1, ...zones.map(z => z[layer] ?? 0));
  return (
    <Svg width="100%" height={244} viewBox="0 0 400 244">
      {zones.map((zone, i) => {
        const coords = zone.boundary.map(p => ({
          x: 200 + (p.lng - (east + west) / 2) * ratio * scale,
          y: 122 - (p.lat - (north + south) / 2) * scale,
        }));
        const value = zone[layer];
        const active = selected === zone.id;
        const fill = active ? colors.accent : value === null ? colors.borderStrong :
          value / max > 0.66 ? colors.secondary : value / max > 0.33 ? colors.successSoft : colors.surface;
        const width = Math.max(...coords.map(p => p.x)) - Math.min(...coords.map(p => p.x));
        return (
          <G key={zone.id} onPress={() => choose(zone.id)}>
            <Polygon points={coords.map(p => p.x + ',' + p.y).join(' ')}
              fill={fill} stroke={active ? colors.accentPressed : colors.secondary} strokeWidth={active ? 3 : 1} />
            {width >= 30 && <Label textAnchor="middle" fontSize={14} fontWeight="bold"
              x={coords.reduce((sum, p) => sum + p.x, 0) / coords.length}
              y={5 + coords.reduce((sum, p) => sum + p.y, 0) / coords.length}
              fill={active || fill === colors.secondary ? colors.white : colors.text}>{i + 1}</Label>}
          </G>
        );
      })}
    </Svg>
  );
}

export function ZoneToggle({ compact = false }: { compact?: boolean }) {
  const { filters, setFilters } = useSearch();
  const open = filters.map || !!filters.cell;
  return (
      <Button accessibilityLabel={open ? 'Close map and clear zone' : undefined}
        label={open ? 'Close map' : compact ? 'Map' : 'Explore map'}
        variant="secondary" size="small"
        icon={<MapIcon size={17} color={colors.accent} />}
        expanded={!!open} onPress={() => setFilters({ map: !open, cell: undefined, radius: undefined })} />
  );
}

export function ZoneMap() {
  const { zones, filters, setFilters, loading, truncated, error } = useSearch();
  const [layer, setLayer] = useState<Layer>('count');
  const [limit, setLimit] = useState(6);
  const choose = (id: string) => setFilters({ cell: filters.cell === id ? undefined : id, radius: undefined });
  const open = filters.map || !!filters.cell;
  return (
    <View style={{ gap: space.sm }}>
      {Platform.OS !== 'web' && <ZoneToggle />}
      {open && Platform.OS === 'web' && filters.city && zones.length > 0 && !error ?
        <ZoneExplorer /> : open && <Card style={{ gap: space.sm }}>
        <AppText bold>{filters.city || 'Choose a city to see its zones'}</AppText>
        {filters.cell && <>
          <AppText>Search from the selected zone centre in a straight line</AppText>
          <View style={row}>
            {[undefined, 1, 3, 5, 10].map(radius => <Chip key={radius ?? 0}
              label={radius ? radius + ' km' : 'Zone only'} selected={filters.radius === radius}
              onPress={() => setFilters({ radius })} />)}
            <Chip label="All zones" onPress={() => setFilters({ cell: undefined, radius: undefined })} />
          </View>
        </>}
        {!!filters.city && (loading ? <AppText>Loading zones…</AppText> : error ? null : !zones.length ?
          <View style={{ gap: space.sm }}>
            <AppText muted accessibilityLiveRegion="polite">No map pins for this search. Try a wider area or change your filters.</AppText>
            <View style={row}>
              {!!filters.area && <Button size="small" variant="secondary" label={'Show all areas in ' + filters.city}
                onPress={() => setFilters({ area: '' })} />}
              {Platform.OS === 'web' && <a target="_blank" rel="noopener noreferrer"
                style={{ display: 'inline-flex', alignItems: 'center', minHeight: 44, color: colors.accent }}
                href={'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent([filters.area, filters.city, 'India'].filter(Boolean).join(', '))}>
                View area in Google Maps ↗
              </a>}
            </View>
          </View> :
          <>
            <View style={row}>
              {(['count', 'rent', 'beds'] as const).map(key => <Chip key={key} label={layers[key]}
                selected={layer === key} onPress={() => setLayer(key)} />)}
            </View>
            <AppText variant="small">North is up. Darker green means higher values. Orange marks your selection. Grey means fewer than three PGs.</AppText>
            <View style={{ backgroundColor: colors.bg }}>
              <Grid zones={zones} selected={filters.cell} layer={layer} choose={choose} />
            </View>
            <AppText variant="small">Select a zone to filter listings. Numbers match the list below. Rent uses the lowest matching room price per PG.</AppText>
            {truncated && <AppText>Showing the 100 busiest zones. Narrow your search by locality.</AppText>}
            <View style={row}>
              {zones.slice(0, limit).map((zone, i) => {
                const value = zone[layer];
                const label = value === null ? 'Limited data' : layer === 'rent' ? inr(value) : value + ' ' + layers[layer];
                return <Chip key={zone.id} selected={filters.cell === zone.id}
                  label={(i + 1) + '. ' + zone.area + ' · ' + label} onPress={() => choose(zone.id)} />;
              })}
            </View>
            {zones.length > limit && <Button variant="ghost" label="More zones" onPress={() => setLimit(limit + 10)} />}
          </>)}
      </Card>}
    </View>
  );
}
