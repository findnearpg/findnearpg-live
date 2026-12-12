import { SignOutButton } from '../../src/SignOutButton';
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { profileUpdateSchema } from '@findnearpg/shared';
import { useState } from 'react';
import { ChevronRight } from '../../src/icons';
import { Pressable, View } from 'react-native';
import { ROLE_LABELS, endpoints, errorMessage, type AccountDeletionResult } from '../../src/api';
import { useAuth } from '../../src/auth';
import { ownerLabel } from '../../src/format';
import { space } from '../../src/theme';
import { TabGate } from '../../src/tab-gate';
import { AppText, Badge, BrandMark, Button, Card, Divider, Field, Notice, Screen } from '../../src/ui';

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
    <Pressable
      accessibilityRole="button"
      accessibilityHint={hint}
      onPress={onPress}
      style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12 }}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <AppText bold>{label}</AppText>
        {value ? (
          <AppText muted variant="caption">
            {value}
          </AppText>
        ) : null}
      </View>
      <ChevronRight size={18} color="#606762" />
    </Pressable>
  );
}

function ProfileEditor() {
  const { user, token, refresh } = useAuth();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const save = async () => {
    const parsed = profileUpdateSchema.safeParse({ fullName: name, phone });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check the form.');
      return;
    }
    if (!token) return;
    setBusy(true);
    try {
      await endpoints.updateProfile(token, parsed.data.fullName, parsed.data.phone ?? '');
      await refresh();
      setEditing(false);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  if (!user) return null;
  if (!editing)
    return (
      <Button
        label="Edit profile"
        size="small"
        variant="secondary"
        onPress={() => {
          setName(user.fullName);
          setPhone(user.phone ?? '');
          setEditing(true);
          setError('');
        }}
      />
    );
  return (
    <View style={{ gap: 12 }}>
      <Field label="Full name" value={name} onChangeText={setName} maxLength={80} required />
      <Field
        label="Mobile number"
        hint="Optional. Shared with owners when you request a visit."
        value={phone}
        onChangeText={setPhone}
        keyboardType="phone-pad"
      />
      {error && <Notice tone="danger">{error}</Notice>}
      <Button label="Save profile" loading={busy} onPress={save} />
      <Button label="Cancel" variant="ghost" disabled={busy} onPress={() => setEditing(false)} />
    </View>
  );
}

function AccountContent() {
  const router = useRouter();
  const { user, ready, deleteAccount, checkAccountDeletion } = useAuth();
  const [deletionOpen, setDeletionOpen] = useState(false);
  const [deletionPassword, setDeletionPassword] = useState('');
  const [deletionPhrase, setDeletionPhrase] = useState('');
  const [deletionBusy, setDeletionBusy] = useState(false);
  const [deletionStatusBusy, setDeletionStatusBusy] = useState(false);
  const [deletionError, setDeletionError] = useState('');
  const [deletionResult, setDeletionResult] = useState<AccountDeletionResult | null>(null);

  const submitDeletion = async () => {
    if (deletionPhrase !== 'DELETE MY ACCOUNT' || !deletionPassword) return;
    setDeletionBusy(true);
    setDeletionError('');
    try {
      setDeletionResult(await deleteAccount(deletionPassword));
      setDeletionOpen(false);
      setDeletionPassword('');
      setDeletionPhrase('');
    } catch (error) {
      setDeletionError(errorMessage(error));
    } finally {
      setDeletionBusy(false);
    }
  };

  const checkDeletion = async () => {
    if (!deletionResult) return;
    setDeletionStatusBusy(true);
    try {
      setDeletionResult(await checkAccountDeletion(deletionResult.requestId));
    } catch (error) {
      setDeletionError(errorMessage(error));
    } finally {
      setDeletionStatusBusy(false);
    }
  };

  const deletionReport = deletionResult ? (
    <Card tone="alt" style={{ gap: space.sm }}>
      <Notice tone="info" title={deletionResult.status === 'completed' ? 'Account deletion complete' : 'Account deletion is processing'}>
        Your account sessions are revoked. Contact details, profile documents and listing photos are removed. Historical visit receipts are kept without your account details so the other participant can retain their history.
      </Notice>
      <AppText muted variant="caption">Request ID: {deletionResult.requestId}</AppText>
      {deletionResult.status === 'pending' ? (
        <Button label="Check deletion status" loading={deletionStatusBusy} variant="secondary" onPress={checkDeletion} />
      ) : null}
    </Card>
  ) : null;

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
        {deletionReport}
        <View style={{ paddingTop: space.xs, gap: 4 }}>
          <BrandMark />
          <AppText variant="display" accessibilityRole="header" style={{ fontSize: 32, lineHeight: 39 }}>
            Your account.
          </AppText>
          <AppText muted>
            Search and browse without an account. Sign in when you want to save PGs or request a visit.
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
          <Divider />
          <Row
            label="Delete account"
            value="Request removal of your FindNearPG account"
            onPress={() => router.push('/account-deletion')}
          />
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
          Booking requests and verified owner contact are included in this release. Online payments and
          automatic plan activation are not enabled yet.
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
          <Badge
            label={user.emailVerified ? 'Email confirmed' : 'Email not confirmed'}
            tone={user.emailVerified ? 'success' : 'warning'}
          />
          {user.ownerStatus ? (
            <Badge
              label={ownerLabel(user.ownerStatus)}
              tone={
                user.ownerStatus === 'approved'
                  ? 'success'
                  : user.ownerStatus === 'rejected'
                    ? 'danger'
                    : 'warning'
              }
            />
          ) : null}
        </View>
        <ProfileEditor />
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
            profile. Create one with a different email if you also rent out rooms.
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
        Owner contact details are shared only after verification, and both owners and renters agree to
        keep them private.
      </Notice>

      <SignOutButton variant="danger" />
      <Card tone="alt" style={{ gap: space.sm }}>
        <AppText variant="subtitle">Delete account</AppText>
        <AppText muted>
          Deletion revokes your sessions, removes personal profile and upload data, and cancels active visit requests. Past visit receipts remain anonymized for the other participant.
        </AppText>
        {!deletionOpen ? (
          <Button
            label="Delete my account"
            variant="danger"
            onPress={() => {
              setDeletionOpen(true);
              setDeletionError('');
            }}
          />
        ) : (
          <View style={{ gap: space.sm }}>
            <Field
              label="Current password"
              value={deletionPassword}
              onChangeText={setDeletionPassword}
              secureTextEntry
              autoCapitalize="none"
              autoComplete="current-password"
              textContentType="password"
              editable={!deletionBusy}
            />
            <Field
              label="Type DELETE MY ACCOUNT to confirm"
              value={deletionPhrase}
              onChangeText={setDeletionPhrase}
              autoCapitalize="characters"
              autoCorrect={false}
              editable={!deletionBusy}
            />
            {deletionError ? <Notice tone="danger">{deletionError}</Notice> : null}
            <Button
              label="Permanently delete account"
              variant="danger"
              loading={deletionBusy}
              disabled={deletionPhrase !== 'DELETE MY ACCOUNT' || !deletionPassword}
              onPress={submitDeletion}
            />
            <Button
              label="Keep account"
              variant="ghost"
              disabled={deletionBusy}
              onPress={() => {
                setDeletionOpen(false);
                setDeletionPassword('');
                setDeletionPhrase('');
                setDeletionError('');
              }}
            />
          </View>
        )}
      </Card>
      <AppText muted center style={{ fontSize: 12.5 }}>
        FindNearPG · Bengaluru · App version {Constants.expoConfig?.version}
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
