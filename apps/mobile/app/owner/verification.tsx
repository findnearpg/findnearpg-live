import { useRouter } from 'expo-router';
import { ownerVerificationSchema } from '@findnearpg/shared';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { endpoints, errorMessage } from '../../src/api';
import { useAuth, signInPath } from '../../src/auth';
import { ownerLabel } from '../../src/format';
import { useQuery } from '../../src/hooks';
import { space } from '../../src/theme';
import { AppText, Badge, Button, Card, Field, LoadingList, Notice, Screen } from '../../src/ui';

export default function OwnerVerificationScreen() {
  const router = useRouter();
  const { user, token, ready } = useAuth();

  const { data, loading, error, reload } = useQuery(
    (signal) =>
      token ? endpoints.ownerProfile(token, signal) : Promise.resolve({ profile: null, documents: [] }),
    [token, ready],
  );

  const [businessName, setBusinessName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [city, setCity] = useState('Bengaluru');
  const [area, setArea] = useState('');
  const [bio, setBio] = useState('');
  const [idRef, setIdRef] = useState('');
  const [propertyRef, setPropertyRef] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const profile = data?.profile;
    if (!profile) return;
    setBusinessName(profile.businessName);
    setContactPhone(profile.contactPhone);
    setWhatsapp(profile.whatsapp ?? '');
    setCity(profile.city);
    setArea(profile.area);
    setBio(profile.bio ?? '');
    for (const doc of data?.documents ?? []) {
      if (doc.docType === 'id_proof') setIdRef(doc.reference);
      if (doc.docType === 'property_proof') setPropertyRef(doc.reference);
    }
  }, [data]);

  const submit = async () => {
    if (!token) return;
    setFormError(null);
    setNotice(null);
    const documents = [
      idRef.trim() ? { docType: 'id_proof' as const, reference: idRef.trim() } : null,
      propertyRef.trim() ? { docType: 'property_proof' as const, reference: propertyRef.trim() } : null,
    ].filter(
      (doc): doc is { docType: 'id_proof' | 'property_proof'; reference: string } => doc !== null,
    );

    const parsed = ownerVerificationSchema.safeParse({
      businessName,
      contactPhone,
      whatsapp: whatsapp || undefined,
      city,
      area,
      bio: bio || undefined,
      documents,
    });
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (typeof key === 'string' && !fieldErrors[key]) fieldErrors[key] = issue.message;
      }
      setErrors(fieldErrors);
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      const result = await endpoints.requestVerification(token, parsed.data);
      setNotice(
        `Verification submitted. Status: ${ownerLabel(result.profile.verificationStatus)}. An admin reviews it before your contact details go live.`,
      );
      reload();
    } catch (caught) {
      setFormError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  if (!ready) {
    return (
      <Screen title="Owner verification" back>
        <LoadingList rows={1} />
      </Screen>
    );
  }

  if (!user) {
    return (
      <Screen title="Owner verification" back>
        <Notice tone="info">Sign in with an owner account to complete verification.</Notice>
        <Button
          label="Owner sign in"
          onPress={() => router.push(signInPath('/owner/verification') as never)}
        />
      </Screen>
    );
  }

  if (user.role !== 'owner') {
    return (
      <Screen title="Owner verification" back>
        <Notice tone="warning">This form is only for owner accounts.</Notice>
      </Screen>
    );
  }

  if (loading) {
    return (
      <Screen title="Owner verification" back>
        <LoadingList rows={1} />
      </Screen>
    );
  }

  if (error) {
    return (
      <Screen title="Owner verification" back>
        <Notice tone="danger" title="Your profile did not load">
          {error}
        </Notice>
        <Button label="Try again" variant="secondary" onPress={reload} />
      </Screen>
    );
  }

  const profile = data?.profile;

  return (
    <Screen title="Owner verification" back testID="owner-verification-screen">
      <View style={{ gap: 4 }}>
        <AppText variant="eyebrow">Owner verification</AppText>
        <AppText variant="display" accessibilityRole="header" style={{ fontSize: 32, lineHeight: 39 }}>
          Tell us who runs this PG.
        </AppText>
        <AppText muted>
          Admins check these details before renters can call or message you. Only reference numbers are
          stored here; do not upload ID images to the app in this release.
        </AppText>
        {profile ? (
          <Badge
            label={ownerLabel(profile.verificationStatus)}
            tone={
              profile.verificationStatus === 'approved'
                ? 'success'
                : profile.verificationStatus === 'rejected'
                  ? 'danger'
                  : 'warning'
            }
          />
        ) : null}
      </View>

      {notice ? <Notice tone="success">{notice}</Notice> : null}
      {formError ? <Notice tone="danger">{formError}</Notice> : null}

      <Card style={{ gap: space.md, padding: space.lg }}>
        <Field
          label="PG or business name"
          placeholder="Sri Lakshmi Residency"
          value={businessName}
          onChangeText={setBusinessName}
          error={errors.businessName}
          required
        />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          <View style={{ flexGrow: 1, minWidth: 200 }}>
            <Field
              label="Contact phone"
              hint="10-digit Indian mobile number"
              placeholder="9845012345"
              value={contactPhone}
              onChangeText={setContactPhone}
              keyboardType="phone-pad"
              autoComplete="tel"
              error={errors.contactPhone}
              required
            />
          </View>
          <View style={{ flexGrow: 1, minWidth: 200 }}>
            <Field
              label="WhatsApp number"
              hint="Optional if the same as phone"
              placeholder="9845012345"
              value={whatsapp}
              onChangeText={setWhatsapp}
              keyboardType="phone-pad"
              error={errors.whatsapp}
            />
          </View>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          <View style={{ flexGrow: 1, minWidth: 200 }}>
            <Field
              label="City"
              value={city}
              onChangeText={setCity}
              autoCapitalize="words"
              error={errors.city}
              required
            />
          </View>
          <View style={{ flexGrow: 1, minWidth: 200 }}>
            <Field
              label="Locality"
              placeholder="Koramangala"
              value={area}
              onChangeText={setArea}
              autoCapitalize="words"
              error={errors.area}
              required
            />
          </View>
        </View>
        <Field
          label="About your PG"
          error={errors.bio}
          hint="Optional. What should renters know about the building or house rules?"
          value={bio}
          onChangeText={setBio}
          multiline
          maxLength={600}
        />
      </Card>

      <Card style={{ gap: space.md, padding: space.lg }}>
        <AppText variant="subtitle">Proof references</AppText>
        <AppText muted style={{ fontSize: 13.5 }}>
          Add at least one reference an admin can check. Use the last 4 digits or a document number;
          never paste a full ID number or a photo.
        </AppText>
        <Field
          label="ID proof reference"
          placeholder="Last four digits only"
          value={idRef}
          onChangeText={setIdRef}
          error={errors.documents}
        />
        <Field
          label="Property proof reference"
          placeholder="Partial utility reference"
          value={propertyRef}
          onChangeText={setPropertyRef}
        />
      </Card>

      <Button label={busy ? 'Submitting…' : 'Submit for verification'} onPress={submit} loading={busy} />
      <Button label="Back to dashboard" variant="ghost" onPress={() => router.replace('/owner')} />
      <View style={{ height: space.sm }} />
    </Screen>
  );
}
