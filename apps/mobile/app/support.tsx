import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { SUPPORT_CATEGORIES, supportRequestSchema } from '@findnearpg/shared';
import { endpoints, errorMessage, retryAfterSeconds } from '../src/api';
import { useAuth } from '../src/auth';
import { useCooldown } from '../src/hooks';
import { colors, radii, space } from '../src/theme';
import { AppText, Button, Card, Field, Notice, Screen } from '../src/ui';

const CATEGORY_LABELS: Record<(typeof SUPPORT_CATEGORIES)[number], string> = {
  account: 'Account or sign-in',
  listing: 'A PG listing',
  booking: 'A visit request',
  payment: 'Rent or deposit',
  other: 'Something else',
};

const FAQ = [
  {
    question: 'Is asking for a visit free?',
    answer:
      'Yes. Searching, shortlisting and asking an owner for a visit cost nothing. Rents shown are monthly and exclude the deposit.',
  },
  {
    question: 'What happens after I send a visit request?',
    answer:
      'The owner accepts or declines it. When they accept, the visit time and their contact details appear under My bookings, and you get a notification in the app.',
  },
  {
    question: 'When can I review a PG?',
    answer:
      'Reviews open once the owner marks your visit as completed. One review per visit; it stays attached to that listing.',
  },
  {
    question: 'Why can I not see the owner’s phone number?',
    answer:
      'Contact details are shared only after the owner has passed verification, because both sides agree to keep them private. Look for the verified badge on the listing.',
  },
  {
    question: 'I did not get my sign-in code.',
    answer:
      'Codes expire after ten minutes and only one can be sent every thirty seconds. Open “Send a new code” on the verify screen once the countdown ends, and check your spam folder.',
  },
  {
    question: 'Can I delete my account or data?',
    answer:
      'Write to support with the category “Account or sign-in”. We reply from the address on your account and remove data that is not needed for an open visit request.',
  },
] as const;

function FaqItem({ question, answer }: { question: string; answer: string }) {
  const [open, setOpen] = useState(false);
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((value) => !value)}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          paddingVertical: 10,
          opacity: pressed ? 0.7 : 1,
        })}
      >
        <AppText bold style={{ flex: 1, fontSize: 14.5 }}>
          {question}
        </AppText>
        <AppText muted style={{ fontSize: 18 }}>
          {open ? '−' : '+'}
        </AppText>
      </Pressable>
      {open ? (
        <AppText muted style={{ fontSize: 13.5, paddingBottom: 10 }}>
          {answer}
        </AppText>
      ) : null}
    </View>
  );
}

export default function SupportScreen() {
  const router = useRouter();
  const { user, token } = useAuth();
  const cooldown = useCooldown();

  const [category, setCategory] = useState<(typeof SUPPORT_CATEGORIES)[number]>('account');
  const [email, setEmail] = useState(user?.email ?? '');
  const [message, setMessage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState<{ reference: string; message: string } | null>(null);

  const send = async () => {
    setError(null);
    const parsed = supportRequestSchema.safeParse({ email, category, message });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check the form and try again.');
      return;
    }
    setBusy(true);
    try {
      const result = await endpoints.createSupportRequest(parsed.data, token);
      setReceipt({ reference: result.reference, message: result.message });
      setMessage('');
      cooldown.start(60);
    } catch (caught) {
      const wait = retryAfterSeconds(caught, 0);
      if (wait > 0) {
        cooldown.start(wait);
      }
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  const sendLabel =
    cooldown.seconds > 0 ? `Send another in ${cooldown.seconds}s` : 'Send another message';

  return (
    <Screen title="Help and support" back testID="support-screen">
      <View style={{ gap: 4 }}>
        <AppText variant="display" accessibilityRole="header" style={{ fontSize: 30, lineHeight: 37 }}>
          Help and support.
        </AppText>
        <AppText muted>
          Answers to the questions renters ask most, and a way to reach a person.
        </AppText>
      </View>

      <Card style={{ paddingVertical: space.xs }}>
        <AppText variant="label">Common questions</AppText>
        {FAQ.map((item, index) => (
          <View key={item.question}>
            {index > 0 ? <View style={{ height: 1, backgroundColor: colors.border }} /> : null}
            <FaqItem question={item.question} answer={item.answer} />
          </View>
        ))}
      </Card>

      {receipt ? (
        <Card tone="alt" style={{ gap: space.sm, padding: space.lg }}>
          <Notice tone="success" title={`Message ${receipt.reference} received`}>
            {receipt.message}
          </Notice>
          <AppText muted style={{ fontSize: 13 }}>
            Keep the reference above if you follow up. We reply to the email you gave us.
          </AppText>
          <Button
            label={sendLabel}
            variant="secondary"
            disabled={cooldown.seconds > 0}
            onPress={() => setReceipt(null)}
          />
        </Card>
      ) : (
        <Card style={{ gap: space.md, padding: space.lg }}>
          <AppText variant="subtitle">Send us a message</AppText>
          <View
            accessibilityRole="radiogroup"
            accessibilityLabel="What is this about?"
            style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}
          >
            {SUPPORT_CATEGORIES.map((option) => {
              const selected = option === category;
              return (
                <Pressable
                  key={option}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  aria-checked={selected}
                  onPress={() => setCategory(option)}
                  style={({ pressed }) => ({
                    borderWidth: selected ? 2 : 1,
                    borderColor: selected ? colors.accent : colors.border,
                    backgroundColor: selected ? colors.accentSoft : colors.surface,
                    borderRadius: radii.pill,
                    paddingHorizontal: 12,
                    paddingVertical: 8,
                    opacity: pressed ? 0.8 : 1,
                  })}
                >
                  <AppText style={{ fontSize: 13, fontWeight: selected ? '600' : '400' }}>
                    {CATEGORY_LABELS[option]}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
          <Field
            label="Email we reply to"
            value={email}
            onChangeText={setEmail}
            autoComplete="email"
            keyboardType="email-address"
            autoCapitalize="none"
            required
          />
          <Field
            label="What happened?"
            hint="A few sentences with the PG name, dates or the code you saw."
            value={message}
            onChangeText={setMessage}
            multiline
            numberOfLines={5}
            maxLength={2000}
            required
          />
          {error ? <Notice tone="danger">{error}</Notice> : null}
          <Button label="Send message" onPress={send} loading={busy} />
          <AppText muted style={{ fontSize: 12.5 }}>
            We only use these details to answer you. See how we handle data in the privacy policy
            below.
          </AppText>
        </Card>
      )}

      <Card style={{ gap: 2 }}>
        <Button
          label="Terms of use"
          variant="ghost"
          fullWidth
          onPress={() => router.push('/legal/terms')}
        />
        <Button
          label="Privacy policy"
          variant="ghost"
          fullWidth
          onPress={() => router.push('/legal/privacy')}
        />
      </Card>
    </Screen>
  );
}
