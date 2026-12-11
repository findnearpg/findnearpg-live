import { useRouter } from 'expo-router';
import { View } from 'react-native';
import { ROLE_LABELS } from '../../src/api';
import { useAuth } from '../../src/auth';
import { ownerLabel } from '../../src/format';
import { space } from '../../src/theme';
import { TabGate } from '../../src/tab-gate';
import {
  AppText,
  Badge,
  BrandMark,
  Button,
  Card,
  Divider,
  Notice,
  Screen,
} from '../../src/ui';

function Row({
  label,
  value,
  onPress,
  hint,
}: {
  label: string;
  value?: string;
  onPress: () => void;
  hint?: string;
}) {
  return (
    <View>
      <Button
        label={label}
        variant="ghost"
        onPress={onPress}
        accessibilityHint={hint}
        fullWidth
      />
      {value ? (
        <AppText muted style={{ fontSize: 13, paddingHorizontal: 4 }}>
          {value}
        </AppText>
      ) : null}
    </View>
  );
}

function AccountContent() {
  const router = useRouter();
  const { user, ready, signOut } = useAuth();

  if (!ready) {
    return (
      <Screen title="Account">
        <AppText muted>Restoring your session…</AppText>
      </Screen>
    );
  }

  if (!user) {
    return (
      <Screen title="Account" testID="account-screen">
        <View style={{ paddingTop: space.xs, gap: 4 }}>
          <BrandMark />
          <AppText variant="display" accessibilityRole="header" style={{ fontSize: 32, lineHeight: 39 }}>
            Your account.
          </AppText>
          <AppText muted>
            Search and browse without an account. Sign in when you want to save PGs or request a
            visit.
          </AppText>
        </View>
        <Card style={{ gap: space.sm, padding: space.lg }}>
          <Button label="Sign in" onPress={() => router.push('/auth/sign-in')} />
          <Button
            label="Create an account"
            variant="secondary"
            onPress={() => router.push('/auth/sign-up')}
          />
          <AppText muted style={{ fontSize: 13 }}>
            Renter accounts save PGs and request visits. Owner accounts add and manage PG listings.
          </AppText>
        </Card>

        <Card style={{ gap: 2 }}>
          <Row
            label="Help and support"
            value="Common questions, contact form, policies"
            onPress={() => router.push('/support')}
          />
          <Divider />
          <Row label="Terms of use" onPress={() => router.push('/legal/terms')} />
          <Divider />
          <Row label="Privacy policy" onPress={() => router.push('/legal/privacy')} />
        </Card>

        <Card tone="alt" style={{ gap: space.sm }}>
          <AppText variant="label">Owner or admin?</AppText>
          <Button
            label="Owner sign in"
            variant="secondary"
            size="small"
            onPress={() => router.push('/auth/sign-in?next=%2Fowner')}
          />
          <Button
            label="Admin moderation sign in"
            variant="secondary"
            size="small"
            onPress={() => router.push('/auth/sign-in?next=%2Fadmin')}
          />
          <AppText muted style={{ fontSize: 12.5 }}>
            Admin access is provisioned by an operator. It cannot be created from this screen.
          </AppText>
        </Card>

        <Notice tone="info" title="Plans and payments">
          Booking requests and verified owner contact are included in this release. Online payments
          and automatic plan activation are not enabled yet.
        </Notice>
      </Screen>
    );
  }

  return (
    <Screen title="Account" testID="account-screen">
      <View style={{ gap: 4, paddingTop: space.xs }}>
        <BrandMark />
        <AppText variant="display" accessibilityRole="header" style={{ fontSize: 32, lineHeight: 39 }}>
          {user.fullName}
        </AppText>
        <AppText muted>{user.email}</AppText>
      </View>

      <Card style={{ gap: space.sm }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Badge label={ROLE_LABELS[user.role]} tone="accent" />
          <Badge label={user.emailVerified ? 'Email confirmed' : 'Email not confirmed'} tone={user.emailVerified ? 'success' : 'warning'} />
          {user.ownerStatus ? (
            <Badge
              label={ownerLabel(user.ownerStatus)}
              tone={user.ownerStatus === 'approved' ? 'success' : user.ownerStatus === 'rejected' ? 'danger' : 'warning'}
            />
          ) : null}
        </View>
        <AppText muted style={{ fontSize: 13.5 }}>
          Session restored on this device. Signing out clears it here only.
        </AppText>
      </Card>

      <Card style={{ gap: 2 }}>
        <Row
          label="Saved PGs"
          value="Your shortlist, stored on your account"
          onPress={() => router.push('/(tabs)/saved')}
        />
        <Divider />
        <Row
          label="Notifications"
          value="Moderation decisions, visit requests and reviews"
          onPress={() => router.push('/notifications')}
        />
        <Divider />
        <Row
          label="My bookings"
          value="Visit requests, owner notes and reviews"
          onPress={() => router.push('/(tabs)/bookings')}
        />
        <Divider />
        <Row
          label="Help and support"
          value="Common questions, contact form, policies"
          onPress={() => router.push('/support')}
        />
        <Divider />
        <Row label="Terms of use" onPress={() => router.push('/legal/terms')} />
        <Divider />
        <Row label="Privacy policy" onPress={() => router.push('/legal/privacy')} />
        {user.role === 'owner' ? (
          <>
            <Divider />
            <Row
              label="Owner dashboard"
              value="Listings, verification and visit requests"
              onPress={() => router.push('/owner')}
            />
          </>
        ) : null}
        {user.role === 'admin' ? (
          <>
            <Divider />
            <Row
              label="Admin moderation"
              value="Owner and listing review queue"
              onPress={() => router.push('/admin')}
            />
          </>
        ) : null}
      </Card>

      {user.role === 'tenant' ? (
        <Card style={{ gap: space.sm }}>
          <AppText variant="subtitle">Run a PG?</AppText>
          <AppText muted>
            Owner accounts need their own signup so listings and verification stay with the owner
            profile. Create one with the same email if you also rent out rooms.
          </AppText>
          <Button
            label="Create an owner account"
            variant="secondary"
            onPress={() => router.push('/auth/sign-up?role=owner')}
          />
        </Card>
      ) : null}

      <Notice tone="info" title="Policies">
        Rents shown are monthly and exclude the deposit. A visit request is not a confirmed booking.
        Owner contact details are shared only after verification, and both owners and renters agree
        to keep them private.
      </Notice>

      <Button
        label="Sign out"
        variant="danger"
        onPress={async () => {
          await signOut();
          router.replace('/(tabs)');
        }}
      />
      <AppText muted center style={{ fontSize: 12.5 }}>
        FindNearPG · Bengaluru · App version 0.1.0
      </AppText>
      <View style={{ height: 8 }} />
    </Screen>
  );
}


export default function AccountScreen() {
  return (
    <TabGate>
      <AccountContent />
    </TabGate>
  );
}
