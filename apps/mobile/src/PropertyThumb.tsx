import { Image } from 'expo-image';
import type { ListingSummary } from '@findnearpg/shared';
import { useAuth } from './auth';
import { photoSource } from './api';
import { colors, radii } from './theme';
import { useLayoutWidth } from './hooks';

export function PropertyThumb({ listing }: { listing: ListingSummary }) {
  const { token } = useAuth();
  const { width } = useLayoutWidth();
  const cover = listing.photos[0];
  if (!cover || width < 460) return null;
  return (
    <Image
      source={photoSource(cover.url, token)}
      accessibilityLabel={cover.alt || listing.title}
      cachePolicy="none"
      contentFit="cover"
      style={{ width: 112, height: 86, borderRadius: radii.sm, backgroundColor: colors.surfaceAlt }}
    />
  );
}
