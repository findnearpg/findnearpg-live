import { SignOutButton } from '../../src/SignOutButton';
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { profileUpdateSchema } from '@findnearpg/shared';
import { useState, type ReactNode } from 'react';
import { Bell, Building2, CalendarDays, ChevronDown, ChevronRight, CircleUserRound, Heart, Info, ShieldCheck } from '../../src/icons';
import FileText from 'lucide-react-native/icons/file-text';
import Pencil from 'lucide-react-native/icons/pencil';
import CircleHelp from 'lucide-react-native/icons/circle-question-mark';
import Trash2 from 'lucide-react-native/icons/trash-2';
import { Pressable, StyleSheet, View } from 'react-native';
import { ROLE_LABELS, endpoints, errorMessage, type AccountDeletionResult } from '../../src/api';
import { useAuth } from '../../src/auth';
import { initials } from '../../src/owner/OwnerFrame';
import { audience, nativeRole, openOwnerSite, portal, workspace } from '../../src/portal';
import { ownerLabel } from '../../src/format';
import { useLayoutWidth } from '../../src/hooks';
import { colors, radii, space } from '../../src/theme';
import { TabGate } from '../../src/tab-gate';
import { AppText, Badge, BrandMark, Button, Card, Divider, Field, LoadingList, Notice, Screen, focusRing } from '../../src/ui';

const mobile = nativeRole === 'tenant';
const renterWeb = portal === 'tenant';
const rentalPolicies = 'Rents shown are monthly and exclude the deposit. A visit request is not a confirmed booking. ' +
  'Owner contact details are shared only after verification, and both owners and renters agree to keep them private.';

function Row({
  label,
  icon: Icon,
  value,
  onPress,
  expanded,
  activity,
}: {
  label: string;
  icon?: typeof Heart;
  value?: string;
  onPress: () => void;
  expanded?: boolean;
  activity?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const decorated = renterWeb && !!Icon;
  const Arrow = expanded === undefined ? ChevronRight : ChevronDown;
  return (
    <Pressable
      accessibilityRole="button"
      aria-expanded={expanded}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        decorated && styles.webRow,
        decorated && activity && { minHeight: 75 },
        decorated && (pressed || hovered) && { backgroundColor: colors.surfaceAlt },
        focusRing(focused),
      ]}
    >
      {mobile && Icon && <Icon size={20} color={colors.accent} />}
      {decorated && (
        <View style={activity ? styles.activityIcon : styles.supportIcon}>
          <Icon size={20} color={activity ? colors.accent : colors.muted} />
        </View>
      )}
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <AppText bold>{label}</AppText>
        {value && !mobile ? (
          <AppText muted variant="caption">
            {value}
          </AppText>
        ) : null}
      </View>
      <Arrow size={18} color={colors.muted} style={expanded ? { transform: [{ rotate: '180deg' }] } : undefined} />
    </Pressable>
  );
}

function LinkGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card style={styles.group}>
      <AppText variant="subtitle" accessibilityRole="header" style={styles.groupTitle}>{title}</AppText>
      {children}
    </Card>
  );
}

function RowDivider() {
  return renterWeb ? <View style={styles.rule} /> : <Divider />;
}

function ProfileEditor() {
  const { user, token, refresh } = useAuth();
  const [saved, setSaved] = useState(false);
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
      setSaved(true);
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
      <>
        {saved && <Notice tone="success">Profile updated.</Notice>}
        <Button
          label="Edit profile"
          icon={renterWeb ? <Pencil size={16} color={colors.onAccent} /> : undefined}
          size="small"
          variant={renterWeb ? 'primary' : 'secondary'}
          onPress={() => {
            setSaved(false);
            setName(user.fullName);
            setPhone(user.phone ?? '');
            setEditing(true);
            setError('');
          }}
        />
      </>
    );
  return (
    <View style={{ gap: 12 }}>
      <Field label="Full name" value={name} onChangeText={setName} maxLength={80} required />
      <Field
        label="Mobile number"
        hint={audience === 'owner' ? 'Optional. Update listing contact details in Verification.' : 'Optional. Shared with owners when you request a visit.'}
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
  const { wide, narrow } = useLayoutWidth();
  const [policiesOpen, setPoliciesOpen] = useState(false);
  const { user, ready, deleteAccount, checkAccountDeletion } = useAuth();
  const [deletionOpen, setDeletionOpen] = useState(false);
  const [deletionPassword, setDeletionPassword] = useState('');
  const [deletionPhrase, setDeletionPhrase] = useState('');
  const [deletionBusy, setDeletionBusy] = useState(false);
  const [deletionStatusBusy, setDeletionStatusBusy] = useState(false);
  const [deletionError, setDeletionError] = useState('');
  const [deletionResult, setDeletionResult] = useState<AccountDeletionResult | null>(null);

  const openDeletion = () => {
    setDeletionOpen(true);
    setDeletionError('');
  };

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
        {mobile || renterWeb ? <LoadingList label="Loading account" layout="rows" rows={2} />
          : <AppText muted>Restoring your session…</AppText>}
      </Screen>
    );
  }

  if (!user) {
    return (
      <Screen title="Account" testID="account-screen">
        {deletionReport}
        <View style={{ paddingTop: space.xs, gap: 4 }}>
          {mobile ? <CircleUserRound size={38} color={colors.accent} /> : !workspace && <BrandMark />}
          {!mobile && <AppText variant="display" accessibilityRole="header" style={{ fontSize: 32, lineHeight: 39 }}>
            Your account.
          </AppText>}
          <AppText muted>
            {workspace ? 'Sign in to manage your properties and visit requests.' :
              'Search and browse without an account. Sign in when you want to save PGs or request a visit.'}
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
            {workspace ? 'Create an owner account to list your PG.' :
              'Renter accounts save PGs and request visits.'}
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

        {!workspace && !mobile && <Notice tone="info" title="Plans and payments">
          Visit requests and verified owner contact are included in this release. Online payments and
          automatic plan activation are not enabled yet.
        </Notice>}
      </Screen>
    );
  }

  if (portal === 'owner') return (
    <Screen wide testID="account-screen">
      <div><h1>Account</h1><p className="op-sub">Manage your personal profile and business settings.</p></div>
      <div className="op-split">
        <section className="op-panel op-box">
          <div className="op-row"><span className="op-avatar">{initials(user.fullName)}</span>
            <div><h2>{user.fullName}</h2><small>Property owner</small></div></div>
          <dl className="op-details">
            <div><dt>Sign-in email</dt><dd><a href={'mailto:' + user.email}>{user.email}</a></dd></div>
            <div><dt>Personal phone</dt><dd>{user.phone || 'Not added'}</dd></div>
          </dl>
          <p>To change the phone number renters see, edit your business details in Verification.</p>
          <ProfileEditor />
        </section>
        <div className="op-column">
          <section className="op-panel op-box">
            <h2>Business settings</h2>
            <Row label="Business details and verification" onPress={() => router.push('/owner/verification')} />
            <Row label="Owner plans" onPress={() => router.push('/owner/plan')} />
            <Row label="Notifications" onPress={() => router.push('/notifications')} />
          </section>
          <section className="op-panel op-box">
            <h2>Help and policies</h2>
            <Row label="Help and support" onPress={() => router.push('/support')} />
            <Row label="Terms of use" onPress={() => router.push('/legal/terms')} />
            <Row label="Privacy policy" onPress={() => router.push('/legal/privacy')} />
          </section>
        </div>
      </div>
      <section className="op-panel op-box op-heading">
        <div className="op-grow"><h2>Account deletion</h2><p>Review what will be removed before confirming your request.</p></div>
        <button className="op-btn danger" onClick={() => router.push('/account-deletion')}>Delete account</button>
      </section>
    </Screen>
  );

  const badges = (
    <View style={[styles.badges, renterWeb && wide && { justifyContent: 'center' }]}>
      <Badge label={ROLE_LABELS[user.role]} tone="accent" />
      <Badge
        label={user.emailVerified ? 'Email confirmed' : 'Email not confirmed'}
        tone={user.emailVerified ? 'success' : 'warning'}
      />
      {user.ownerStatus ? (
        <Badge
          label={ownerLabel(user.ownerStatus)}
          tone={user.ownerStatus === 'approved' ? 'success' : user.ownerStatus === 'rejected' ? 'danger' : 'warning'}
        />
      ) : null}
    </View>
  );

  const activity = (
    <>
      {audience === 'tenant' && (
        <>
          <Row
            activity
            icon={Heart}
            label="Saved PGs"
            value="Compare saved rooms"
            onPress={() => router.push('/(tabs)/saved')}
          />
          <RowDivider />
        </>
      )}
      <Row
        activity
        icon={Bell}
        label="Notifications"
        value={renterWeb ? 'Visit and review updates' : 'Moderation decisions, visit requests and reviews'}
        onPress={() => router.push('/notifications')}
      />
      {audience === 'tenant' && (
        <>
          <RowDivider />
          <Row
            activity
            icon={CalendarDays}
            label="Visit requests"
            value="Status and owner notes"
            onPress={() => router.push('/(tabs)/bookings')}
          />
        </>
      )}
    </>
  );

  const support = (
    <>
      <Row
        icon={renterWeb ? CircleHelp : Info}
        label="Help and support"
        value="Common questions, contact form, policies"
        onPress={() => router.push('/support')}
      />
      <RowDivider />
      <Row icon={renterWeb ? FileText : Info} label="Terms of use" onPress={() => router.push('/legal/terms')} />
      <RowDivider />
      <Row icon={ShieldCheck} label="Privacy policy" onPress={() => router.push('/legal/privacy')} />
    </>
  );

  const deletion = renterWeb && !deletionOpen ? (
    <View style={{ alignSelf: 'flex-start' }}>
      <Button label="Delete my account" size="small" variant="ghost"
        icon={<Trash2 size={16} color={colors.accent} />} onPress={openDeletion} />
    </View>
  ) : (
    <Card tone="alt" style={{ gap: space.sm }}>
      <AppText variant="subtitle" accessibilityRole="header">Delete account</AppText>
      <AppText muted>
        Deletion revokes your sessions, removes personal profile and upload data, and cancels active visit requests. Past visit receipts remain anonymized for the other participant.
      </AppText>
      {!deletionOpen ? (
        <Button label="Delete my account" variant="danger" onPress={openDeletion} />
      ) : (
        <>
          <Button label="Set or reset password by email" variant="ghost" size="small"
            onPress={() => router.push({ pathname: '/auth/recover', params: { email: user.email, next: '/account' } })} />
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
        </>
      )}
    </Card>
  );

  if (renterWeb) {
    const ownerInvite = user.role === 'tenant' && (
      <Card style={styles.invite}>
        <View style={styles.inviteTitle}>
          <Building2 size={20} color={colors.accent} />
          <AppText variant="subtitle" accessibilityRole="header">Run a PG?</AppText>
        </View>
        <AppText muted variant="small">
          Create a separate owner account with a different email to list your property.
        </AppText>
        <Button label="List your PG" size="small" variant="secondary" onPress={openOwnerSite} />
      </Card>
    );

    return (
      <Screen wide testID="account-screen">
        <View style={[styles.page, wide && styles.widePage]}>
          <View style={styles.heading}>
            <AppText variant={narrow ? 'title' : 'display'} accessibilityRole="header" headingLevel={1}>
              My account
            </AppText>
            <SignOutButton variant="ghost" size="small" />
          </View>
          <View style={wide ? styles.columns : styles.stack}>
            <View style={[styles.stack, wide && styles.sidebar]}>
              <Card style={[styles.profile, wide && { padding: space.xl }]}>
                <View style={wide ? styles.stack : styles.compactIdentity}>
                  <View aria-hidden style={[styles.avatar, !wide && styles.compactAvatar]}>
                    <AppText variant={wide ? 'title' : 'subtitle'} accent>{initials(user.fullName)}</AppText>
                  </View>
                  <View style={[{ gap: space.xxs }, !wide && { flex: 1, minWidth: 0 }]}>
                    <AppText center={wide} variant={wide ? 'title' : 'subtitle'} accessibilityRole="header">
                      {user.fullName}
                    </AppText>
                    <AppText center={wide} muted variant="small">{user.email}</AppText>
                    {!wide && badges}
                  </View>
                </View>
                {wide && badges}
                <ProfileEditor />
              </Card>
              {wide && ownerInvite}
            </View>
            <View style={[styles.stack, wide && { flex: 1, minWidth: 0 }]}>
              <LinkGroup title="My activity">{activity}</LinkGroup>
              <LinkGroup title="Help and policies">
                {support}
                <RowDivider />
                <Row icon={Info} label="Rental policies" expanded={policiesOpen}
                  onPress={() => setPoliciesOpen(open => !open)} />
                {policiesOpen && <AppText muted variant="small" style={styles.policyText}>{rentalPolicies}</AppText>}
              </LinkGroup>
              {!wide && ownerInvite}
              {deletion}
            </View>
          </View>
        </View>
      </Screen>
    );
  }

  return (
    <Screen title="Account" testID="account-screen">
      {mobile ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <View style={{ width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center',
            backgroundColor: colors.accentSoft }}>
            <AppText bold accent>{initials(user.fullName)}</AppText>
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="subtitle">{user.fullName}</AppText>
            <AppText variant="small" muted>{user.email}</AppText>
          </View>
        </View>
      ) : <View style={{ gap: 4, paddingTop: space.xs }}>
        {!workspace && <BrandMark />}
        <AppText variant="display" accessibilityRole="header" style={{ fontSize: 32, lineHeight: 39 }}>
          {user.fullName}
        </AppText>
        <AppText muted>{user.email}</AppText>
      </View>}

      <Card style={{ gap: space.sm }}>
        {badges}
        <ProfileEditor />
      </Card>
      <Card style={{ gap: 2 }}>
        {activity}
        <Divider />
        {support}
        {user.role === 'owner' ? (
          <>
            <Divider />
            <Row label="Business verification" onPress={() => router.push('/owner/verification')} />
            <Row label="Plans" onPress={() => router.push('/owner/plan')} />
            <Row label="Renter reviews" onPress={() => router.push('/owner?view=reviews')} />
          </>
        ) : null}
      </Card>
      {audience === 'tenant' && <Notice tone="info" title="Policies">{rentalPolicies}</Notice>}
      {!workspace && <SignOutButton variant="danger" />}
      {deletion}
      <AppText muted center style={{ fontSize: 12.5 }}>
        FindNearPG · Bengaluru · App version {Constants.expoConfig?.version}
      </AppText>
      {!mobile && <View style={{ height: 8 }} />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { width: '100%', maxWidth: 600, alignSelf: 'center', gap: space.md },
  widePage: { maxWidth: 1000, paddingTop: space.sm, gap: space.xl },
  heading: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center' },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: space.xl },
  stack: { gap: space.md },
  sidebar: { width: '34%', minWidth: 280 },
  profile: { gap: space.md, borderRadius: radii.lg },
  compactIdentity: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  compactAvatar: { minWidth: 52, minHeight: 52 },
  avatar: {
    minWidth: 72, minHeight: 72, padding: space.xxs, borderRadius: radii.pill, backgroundColor: colors.accentSoft,
    alignSelf: 'center', alignItems: 'center', justifyContent: 'center',
  },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  invite: { padding: space.lg, borderRadius: radii.lg, backgroundColor: colors.sand },
  inviteTitle: { flexDirection: 'row', alignItems: 'center', gap: space.xs, flexWrap: 'wrap' },
  group: { gap: 0, borderRadius: radii.lg, padding: space.xs },
  groupTitle: { padding: space.sm, paddingBottom: space.xs },
  row: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  webRow: { minHeight: 54, padding: space.sm, borderRadius: radii.md },
  activityIcon: {
    width: 40, height: 40, borderRadius: radii.md, backgroundColor: colors.accentSoft,
    alignItems: 'center', justifyContent: 'center',
  },
  supportIcon: { width: 24, alignItems: 'center' },
  rule: { height: 1, backgroundColor: colors.border, marginHorizontal: space.sm },
  policyText: { paddingHorizontal: space.sm, paddingBottom: space.sm },
});

export default function AccountScreen() {
  return (
    <TabGate>
      <AccountContent />
    </TabGate>
  );
}
