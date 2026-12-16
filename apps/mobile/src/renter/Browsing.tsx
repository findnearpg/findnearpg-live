import Bookmark from 'lucide-react-native/icons/bookmark';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { FOOD_LABELS, GENDER_LABELS, type ListingSummary } from '@findnearpg/shared';
import { inr, ratingText } from '../format';
import { queryFor, SORT_LABELS, useSearch, type SearchFilters } from '../search-state';
import { AppText, Button, Card, Chip, Notice } from '../ui';
import { colors } from '../theme';
export function roomLabel(sharing: number) {
  return sharing === 1 ? 'Single room' : sharing + '-sharing';
}

export function describeSearch(filters: SearchFilters) {
  return [
    filters.city || 'All cities', filters.area,
    filters.cell && (filters.radius ? filters.radius + ' km from zone centre' : 'Selected map zone'),
    filters.gender !== 'any' && GENDER_LABELS[filters.gender],
    filters.food && FOOD_LABELS[filters.food], ...filters.amenities,
    filters.sharing && roomLabel(filters.sharing), filters.available && 'Beds available',
    filters.sort !== 'relevance' && SORT_LABELS[filters.sort],
    filters.maxRent && 'up to ' + inr(filters.maxRent),
  ].filter(Boolean).join(' · ');
}

export function SaveSearch({ compact = false }: { compact?: boolean }) {
  const { library, filters } = useSearch();
  const query = queryFor(filters, 1);
  const saved = library.saved.find(item =>
    queryFor({ ...item.filters, map: filters.map }, 1) === query);
  const label = saved ? 'Remove saved search' : 'Save search on this device';
  return (
    <View style={{ gap: 6, maxWidth: '100%' }}>
      <Button size="small" variant="secondary"
        icon={<Bookmark size={17} color={colors.accent} fill={saved ? colors.accent : 'none'} />}
        label={compact && !saved ? 'Save search' : label}
        accessibilityLabel={label}
        disabled={library.busy || !library.loaded} onPress={() => library.toggle(saved?.query ?? query)} />
      {saved && <AppText accessibilityLiveRegion="polite" variant="caption" muted>Saved on this device. Reopen from Home.</AppText>}
      {library.failure && <Notice tone="warning">{library.failure}</Notice>}
      {!library.loaded && !!library.failure && <Button label="Retry" onPress={library.retry} />}
    </View>
  );
}

export function ContinueBrowsing() {
  const { library, setFilters } = useSearch();
  const router = useRouter();
  if (!library.saved.length && !library.viewed.length) return null;
  return (
    <Card style={{ gap: 10 }}>
      {library.saved.length > 0 && <>
        <AppText variant="subtitle" accessibilityRole="header">Saved searches on this device</AppText>
        {library.saved.map(item => (
          <View key={item.query} style={{ gap: 6, borderBottomWidth: 1, borderColor: colors.border }}>
            <AppText bold variant="small">{describeSearch(item.filters)}</AppText>
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              <Button size="small" label="Run search" onPress={() => {
                setFilters(item.filters);
                router.navigate('/search');
              }} />
              <Button size="small" variant="ghost" label="Remove" disabled={library.busy}
                onPress={() => library.toggle(item.query)} />
            </View>
          </View>
        ))}
        {library.failure && <Notice tone="warning">{library.failure}</Notice>}
      </>}
      {library.viewed.length > 0 && <>
        <AppText variant="subtitle" accessibilityRole="header">Recently viewed</AppText>
        {library.viewed.map(item => (
          <Button key={item.id} label={item.title + ' · ' + item.area} variant="secondary"
            onPress={() => router.push('/listing/' + item.id)} />
        ))}
        <Button label="Clear history" size="small" variant="ghost" onPress={library.clear} />
      </>}
    </Card>
  );
}

export function CompareSaved({ items }: { items: ListingSummary[] }) {
  const [ids, setIds] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const chosen = items.filter(item => ids.includes(item.id));
  const [left, right] = chosen;
  const metrics: [string, (item: ListingSummary) => string][] = [
    ['PG', item => item.title], ['Location', item => item.area + ', ' + item.city],
    ['Monthly rent from', item => inr(item.minRent)], ['Available beds', item => String(item.availableBeds)],
    ['PG type', item => GENDER_LABELS[item.genderPolicy]], ['Meals', item => FOOD_LABELS[item.foodPolicy]],
    ['Reviews', item => ratingText(item.rating, item.reviewCount)],
    ['Amenities', item => item.amenities.join(', ') || 'Not listed'],
  ];
  return (
    <View style={{ gap: 10 }}>
      <Button variant="secondary" label={open ? 'Close comparison' : 'Compare saved PGs'}
        expanded={open} onPress={() => setOpen(!open)} />
      {open && <Card style={{ gap: 12 }}>
        <AppText accessibilityLiveRegion="polite">Choose two PGs · {chosen.length} of 2 selected</AppText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {items.map(item => <Chip key={item.id} label={item.title} selected={ids.includes(item.id)}
            onPress={() => setIds(ids.includes(item.id) ? ids.filter(id => id !== item.id)
              : [...chosen.slice(-1).map(entry => entry.id), item.id])} />)}
        </View>
        {left && right && <>
          {metrics.map(([label, value]) => (
            <View key={label} style={{ gap: 5, paddingTop: 8, borderTopWidth: 1, borderColor: colors.border }}>
              <AppText variant="caption" muted>{label}</AppText>
              <View style={{ flexDirection: 'row', gap: 14 }}>
                {chosen.map(item => <View key={item.id} accessible style={{ flex: 1 }}
                  accessibilityLabel={item.title + ', ' + label + ', ' + value(item)}><AppText variant="small" bold>{value(item)}</AppText></View>)}
              </View>
            </View>
          ))}
          {chosen.map(item => <Button key={item.id} label={'View ' + item.title} variant="secondary"
            onPress={() => router.push('/listing/' + item.id)} />)}
        </>}
      </Card>}
    </View>
  );
}
