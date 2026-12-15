import { Image, Text, View } from 'react-native';
import { colors, fonts } from './theme';

export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Image
        accessibilityLabel="FindNearPG"
        source={require('../assets/favicon.png')}
        style={{ width: compact ? 29 : 34, height: compact ? 29 : 34 }}
      />
      <Text
        style={{
          fontFamily: fonts.display,
          fontSize: compact ? 19 : 23,
          letterSpacing: -0.9,
          color: colors.heading,
        }}
      >
        FindNear<Text style={{ color: colors.accent }}>PG</Text>
      </Text>
    </View>
  );
}
