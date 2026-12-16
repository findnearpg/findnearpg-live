import { View } from 'react-native';
import { publicAnswers } from '@findnearpg/shared/src/public-answers.mjs';
import { AppText, Card } from '../ui';

export function SearchAnswers() {
  return <View style={{ gap: 12 }}>
    <AppText variant="title" accessibilityRole="header">Before you request a visit</AppText>
    {publicAnswers.map(({ question, answer }) => <Card key={question} style={{ gap: 6 }}>
      <AppText variant="subtitle" accessibilityRole="header" headingLevel={3}>{question}</AppText>
      <AppText muted>{answer}</AppText>
    </Card>)}
  </View>;
}
