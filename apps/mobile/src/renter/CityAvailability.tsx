import { View } from 'react-native';
import { useRouter } from 'expo-router';
import Building2 from 'lucide-react-native/icons/building-2';
import { MapPin } from '../icons';
import { colors, space } from '../theme';
import { AppText, Button, Card, Screen } from '../ui';
import { useSearch, DEFAULT_FILTERS } from '../search-state';
import { LocationPicker } from './LocationPicker';
import type { City } from './places';

export function ComingSoon({ cities }: { cities: City[] }) {
  const { filters, setFilters } = useSearch();
  const router = useRouter();
  return <Screen wide testID="city-coming-soon">
    <View style={{ width: '100%', maxWidth: 600, alignSelf: 'center', gap: space.lg, paddingVertical: space.lg }}>
      <Card style={{ padding: space.xs }}>
        <LocationPicker cities={cities} cityOnly />
      </Card>
      <Card style={{ gap: space.lg, padding: space.xl, alignItems: 'center' }}>
        <View style={{ backgroundColor: colors.sand, width: 104, height: 104, borderRadius: 52,
          alignItems: 'center', justifyContent: 'center' }}>
          <Building2 color={colors.accent} size={48} strokeWidth={1.5} />
        </View>
        <View style={{ gap: space.sm, alignItems: 'center' }} accessibilityLiveRegion="polite">
          <AppText variant="title" center accessibilityRole="header">Coming soon to {filters.city}</AppText>
          <AppText muted center>We don’t have PG listings in {filters.city} yet. Choose another city to start your search.</AppText>
        </View>
        <Button label="Explore Bengaluru" onPress={() => {
          setFilters(DEFAULT_FILTERS);
          router.navigate('/search');
        }} />
      </Card>
    </View>
  </Screen>;
}

export function AreaTag() {
  const { filters, setFilters } = useSearch();
  if (!filters.area) return null;
  return <View style={{ alignSelf: 'flex-start', maxWidth: '100%' }}>
    <Button size="small" variant="secondary" label={filters.area + '   ×'} accessibilityLabel={'Remove area ' + filters.area}
      icon={<MapPin size={16} color={colors.accent} />} onPress={() => setFilters({ area: '' })} />
  </View>;
}
