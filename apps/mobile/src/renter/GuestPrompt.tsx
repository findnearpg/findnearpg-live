import { BudgetShortcuts } from './Discovery';
import { useRouter } from 'expo-router';
import { View } from 'react-native';
import { signInPath } from '../auth';
import { CalendarDays, Heart } from '../icons';
import { colors, space } from '../theme';
import { AppText, Button, Card } from '../ui';

export function GuestPrompt({ page }: { page: '/saved' | '/bookings' }) {
  const router = useRouter();
  const saved = page === '/saved';
  const Icon = saved ? Heart : CalendarDays;
  return (
    <>
      <Card style={{ gap: space.md, padding: space.lg }}>
        <View style={{
          width: 56, height: 56, borderRadius: 28, backgroundColor: colors.accentSoft,
          alignItems: 'center', justifyContent: 'center',
        }}>
          <Icon size={26} color={colors.accent} />
        </View>
        <View style={{ gap: 6 }}>
          <AppText variant="subtitle">{saved ? 'Keep your favourites together' : 'Track your visits'}</AppText>
          <AppText variant="small" muted>
            {saved ? 'Tap the heart on a PG to save it. Sign in to see your shortlist on any device.'
              : 'Sign in to request a visit and see the owner’s reply. Your visit is confirmed once the owner accepts.'}
          </AppText>
        </View>
        <Button label={saved ? 'Sign in to see saved PGs' : 'Sign in to see visit requests'}
          onPress={() => router.push(signInPath(page))} />
        <Button label="Create an account" variant="secondary"
          onPress={() => router.push({ pathname: '/auth/sign-up', params: { next: page } })} />
        <Button label="Browse PGs" variant="ghost" onPress={() => router.navigate('/search')} />
      </Card>
      <BudgetShortcuts title="Browse Bengaluru by budget" />
    </>
  );
}
