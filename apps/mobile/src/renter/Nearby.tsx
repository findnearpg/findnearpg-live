import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { useSearch } from '../search-state';
import { AppText, Button, Chip } from '../ui';
import { isComingSoon, type City } from './places';
import { position, placeAt } from './current-place';

export function Nearby({ cities }: { cities: City[] }) {
  const { filters, setFilters } = useSearch();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const active = useRef<AbortController | null>(null);
  useEffect(() => {
    setBusy(false);
    setNotice('');
    return () => {
      active.current?.abort();
      active.current = null;
    };
  }, [filters.city, filters.area, filters.cell]);

  async function locate() {
    if (active.current) return;
    const controller = new AbortController();
    const { signal } = controller;
    active.current = controller;
    setNotice('');
    setBusy(true);
    const timer = setTimeout(() => {
      controller.abort();
      active.current = null;
      setBusy(false);
      setNotice('Location timed out. Try again or search by area.');
    }, 20000);
    signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
    try {
      const coords = await position(signal);
      if (signal.aborted) return;
      if (!coords) return setNotice('Location access is off. Allow access or search by area.');
      if (coords.accuracy === null || coords.accuracy > 500) {
        return setNotice('Location is too imprecise. Try again outside or search by area.');
      }
      const place = await placeAt(coords, signal, cities);
      if (signal.aborted) return;
      if ('city' in place && place.city.length <= 60 && isComingSoon(place.city, cities)) {
        setFilters({ city: place.city, area: '', cell: undefined, radius: undefined });
        return;
      }
      const { latLngToCell } = await import('h3-js');
      if (signal.aborted) return;
      const cell = latLngToCell(coords.latitude, coords.longitude, 8);
      setFilters({ city: '', area: '', cell, radius: filters.radius ?? 3 });
    } catch {
      if (!signal.aborted) setNotice('Could not get your location. Check location access or search by area.');
    } finally {
      controller.abort();
      if (active.current === controller) {
        active.current = null;
        setBusy(false);
      }
    }
  }

  return <View style={{ gap: 6, maxWidth: '100%' }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
      <Button label={filters.cell ? 'Update location' : 'Near me'} variant="secondary" size="small"
        loading={busy} onPress={locate} />
      {filters.cell && <>
        {[1, 3, 5, 10].map(radius => <Chip key={radius} label={radius + ' km'}
          selected={filters.radius === radius} onPress={() => setFilters({ radius })} />)}
        <Button label="Clear distance" size="small" variant="ghost"
          onPress={() => setFilters({ cell: undefined, radius: undefined })} />
      </>}
      {!filters.area && <AppText muted variant="caption" style={{ flexShrink: 1 }}>
        {filters.cell ? 'Approximate straight-line distance. Only PGs with a location pin are shown.'
          : 'Find PGs within 3 km using your approximate location.'}
      </AppText>}
    </View>
    {!!notice && <AppText accessibilityLiveRegion="polite" variant="small">{notice}</AppText>}
  </View>;
}
