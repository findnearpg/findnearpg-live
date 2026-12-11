import { useRouter } from 'expo-router';
import { BUDGET_PRESETS } from '@findnearpg/shared';
import { useMemo } from 'react';
import { Pressable, View } from 'react-native';
import { endpoints } from '../../src/api';
import { useAuth } from '../../src/auth';
import { ListingCard } from '../../src/ListingCard';
import { inr } from '../../src/format';
import { useLayoutWidth, useQuery } from '../../src/hooks';
import { useSearch } from '../../src/search-state';
import { colors, space } from '../../src/theme';
import { TabGate } from '../../src/tab-gate';
import {
  AppText,
  Badge,
  BrandMark,
  Button,
  Card,
  Chip,
  EmptyState,
  ErrorState,
  LoadingList,
  Notice,
  Screen,
  SectionHeading,
} from '../../src/ui';

const TRUST_POINTS = [
  {
    title: 'Boys, Girls and Co-ed filters',
    body: 'Filter by who a PG is for before you spend time reading.',
  },
  {
    title: 'Owner contact shown after approval',
    body: 'Phone and WhatsApp appear once we have verified the owner.',
  },
  {
    title: 'Shortlist and booking request in one place',
    body: 'Save rooms, request a visit and follow the status in My Bookings.',
  },
];

function HomeContent() {
  const router = useRouter();
  const { wide, desktop } = useLayoutWidth();
  const { user } = useAuth();
  const { setFilters } = useSearch();

  const { data, loading, error, reload } = useQuery(
    async (signal) => {
      const [featured, cities] = await Promise.all([
        endpoints.search('city=Bengaluru&sort=relevance&page=1&pageSize=4', signal),
        endpoints.cities(signal),
      ]);
      return { featured, cities };
    },
    [],
  );

  const hasDemo = useMemo(
    () => data?.featured.items.some((item) => item.isDemo) ?? false,
    [data],
  );

  const goToSearch = (patch?: Parameters<typeof setFilters>[0]) => {
    if (patch) setFilters(patch);
    router.push('/(tabs)/search');
  };

  const openOwner = () => {
    if (user?.role === 'owner') router.push('/owner');
    else router.push('/auth/sign-up?role=owner');
  };

  const featured = data?.featured.items ?? [];

  return (
    <Screen testID="home-screen">
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingTop: space.xs }}>
        <BrandMark />
        <View style={{ flex: 1 }} />
        <Badge label="Bengaluru" />
      </View>

      <View style={{ gap: space.md, paddingTop: space.sm }}>
        <AppText variant="eyebrow">Bengaluru PGs, verified</AppText>
        <AppText
          variant="display"
          accessibilityRole="header"
          style={{
            fontSize: desktop ? 48 : wide ? 40 : 33,
            lineHeight: desktop ? 56 : wide ? 47 : 40,
            color: colors.heading,
            maxWidth: 620,
          }}
        >
          A room that feels right, near the work you do.
        </AppText>
        <AppText style={{ fontSize: wide ? 18 : 16, lineHeight: wide ? 28 : 25, maxWidth: 580 }}>
          Search by area, set a monthly budget from ₹5,000 to ₹20,000, and compare sharing options,
          meals and amenities before you request a visit.
        </AppText>
        <View style={{ flexDirection: wide ? 'row' : 'column', gap: space.sm, paddingTop: space.xs }}>
          <Button label="Search PGs near me" onPress={() => goToSearch()} />
          <Button
            label="I own a PG"
            variant="secondary"
            onPress={openOwner}
            accessibilityHint="Register as an owner and list your PG"
          />
        </View>
      </View>

      {hasDemo ? (
        <Notice tone="warning" title="Staging demo inventory">
          These listings are labelled sample data for testing the journey. Photos are licensed stock
          images, not the actual property.
        </Notice>
      ) : null}

      <View style={{ gap: space.sm }}>
        <AppText variant="label">Monthly budget</AppText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {BUDGET_PRESETS.map((budget) => (
            <Chip
              key={budget}
              label={`Under ${inr(budget)}`}
              onPress={() => goToSearch({ maxRent: budget, city: 'Bengaluru' })}
              accessibilityHint={`Shows PGs renting for up to ${inr(budget)} a month`}
            />
          ))}
          <Chip label="Any budget" onPress={() => goToSearch({ maxRent: null })} />
        </View>
      </View>

      <View style={{ gap: space.sm }}>
        <AppText variant="label">Popular cities</AppText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {(data?.cities.items ?? [{ city: 'Bengaluru', listings: 0 }]).map((city) => (
            <Chip
              key={city.city}
              label={city.listings > 0 ? `${city.city} · ${city.listings}` : city.city}
              onPress={() => goToSearch({ city: city.city, area: '' })}
            />
          ))}
        </View>
      </View>

      <View style={{ gap: space.sm }}>
        <SectionHeading
          title="Verified PGs in Bengaluru"
          description="Approved listings with photos, rent and beds free right now."
          action={
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="See all Bengaluru PGs"
              onPress={() => goToSearch({ city: 'Bengaluru', area: '' })}
              style={({ pressed }) => [{ opacity: pressed ? 0.6 : 1, paddingVertical: 8 }]}
            >
              <AppText accent bold style={{ fontSize: 14 }}>
                See all
              </AppText>
            </Pressable>
          }
        />

        {loading ? <LoadingList rows={2} /> : null}
        {!loading && error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : null}
        {!loading && !error && featured.length === 0 ? (
          <EmptyState
            title="No approved PGs yet"
            body="New listings appear here after an admin approves them. Try the search filters or check back soon."
            actionLabel="Open search"
            onAction={() => goToSearch()}
          />
        ) : null}
        {!loading && !error && featured.length > 0 ? (
          <View
            style={{
              flexDirection: wide ? 'row' : 'column',
              flexWrap: 'wrap',
              gap: space.md,
            }}
          >
            {featured.map((listing) => (
              <View key={listing.id} style={{ width: wide ? '48.5%' : '100%' }}>
                <ListingCard
                  listing={listing}
                  onPress={() => router.push(`/listing/${listing.id}`)}
                />
              </View>
            ))}
          </View>
        ) : null}
      </View>

      <Card tone="alt" style={{ gap: space.md, padding: space.lg }}>
        <AppText variant="eyebrow">How FindNearPG works</AppText>
        <View style={{ gap: space.md }}>
          {TRUST_POINTS.map((point, index) => (
            <View key={point.title} style={{ flexDirection: 'row', gap: space.sm }}>
              <View
                style={{
                  width: 26,
                  height: 26,
                  borderRadius: 13,
                  backgroundColor: colors.accentSoft,
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginTop: 2,
                }}
              >
                <AppText bold accent style={{ fontSize: 13 }}>
                  {index + 1}
                </AppText>
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <AppText bold style={{ fontSize: 15 }}>
                  {point.title}
                </AppText>
                <AppText muted style={{ fontSize: 14 }}>
                  {point.body}
                </AppText>
              </View>
            </View>
          ))}
        </View>
      </Card>

      <Card style={{ gap: space.sm, padding: space.lg }}>
        <AppText variant="eyebrow">For PG owners</AppText>
        <AppText variant="title">List your PG, once it is verified.</AppText>
        <AppText muted>
          Add your rooms, sharing prices and photos. Our team reviews every new listing and edit
          before renters see it.
        </AppText>
        <View style={{ flexDirection: wide ? 'row' : 'column', gap: space.sm }}>
          <Button label="List your PG" onPress={openOwner} />
          <Button
            label="Owner sign in"
            variant="secondary"
            onPress={() => router.push('/auth/sign-in?next=%2Fowner')}
          />
        </View>
      </Card>

      <View style={{ gap: 4, paddingTop: space.sm }}>
        <AppText muted style={{ fontSize: 12.5 }}>
          {featured.length > 0
            ? `Showing ${featured.length} of ${data?.featured.total ?? 0} approved PGs in Bengaluru.`
            : 'Browse approved PGs in Bengaluru.'}{' '}
          Rents are monthly and exclude the deposit.
        </AppText>
        <AppText muted style={{ fontSize: 12.5 }}>
          FindNearPG · Rent a PG without the guesswork.
        </AppText>
      </View>
    </Screen>
  );
}


export default function HomeScreen() {
  return (
    <TabGate>
      <HomeContent />
    </TabGate>
  );
}
