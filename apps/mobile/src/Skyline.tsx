import { Image } from 'expo-image';

export function Skyline({ horizontal }: { horizontal: boolean }) {
  return <Image accessibilityLabel="Bengaluru skyline" priority="high" contentFit="contain"
    source={require('../assets/bengaluru.webp')}
    style={[{ aspectRatio: 1320 / 411, alignSelf: 'flex-end' }, horizontal
      ? { position: 'absolute', bottom: -1, right: 0, width: '57%' }
      : { width: '100%', maxWidth: 520, marginTop: 14, alignSelf: 'center' }]} />;
}
