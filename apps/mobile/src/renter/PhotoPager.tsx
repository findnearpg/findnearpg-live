import type { ListingDetail } from '@findnearpg/shared';
import { Image } from 'expo-image';
import { useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { photoRenditionUrl, photoSource } from '../api';
import { useReducedMotion } from '../hooks';
import ChevronLeft from 'lucide-react-native/icons/chevron-left';
import { ChevronRight, ImageOff } from '../icons';
import { colors, radii } from '../theme';
import { AppText } from '../ui';

type Photo = ListingDetail['photos'][number];

export function PhotoPager({ listing, token }: { listing: ListingDetail; token: string | null }) {
  const [width, setWidth] = useState(0);
  const [index, setIndex] = useState(0);
  const [failed, setFailed] = useState<string[]>([]);
  const list = useRef<FlatList<Photo>>(null);
  const reduced = useReducedMotion();
  const photos = listing.photos;
  const position = Math.min(index, photos.length - 1);
  const go = (next: number) => {
    list.current?.scrollToIndex({ index: next, animated: !reduced });
    setIndex(next);
  };
  return (
    <View onLayout={event => setWidth(event.nativeEvent.layout.width)} style={styles.frame}>
      {width > 0 && (
        <FlatList
          key={width}
          ref={list}
          data={photos}
          initialNumToRender={1}
          windowSize={3}
          initialScrollIndex={position}
          keyExtractor={item => item.id}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          getItemLayout={(_, i) => ({ index: i, length: width, offset: width * i })}
          onMomentumScrollEnd={event => setIndex(Math.max(0, Math.round(event.nativeEvent.contentOffset.x / width)))}
          renderItem={({ item, index: photoIndex }) => (
            <View style={{ width, alignItems: 'center', justifyContent: 'center' }}>
              {failed.includes(item.id) ? (
                <Pressable accessibilityRole="button" accessibilityLabel={`Retry photo ${photoIndex + 1}`}
                  onPress={() => setFailed(current => current.filter(id => id !== item.id))}
                  style={{ minHeight: 48, alignItems: 'center', justifyContent: 'center' }}>
                  <ImageOff size={24} color={colors.muted} />
                  <AppText muted>Photo unavailable · Tap to retry</AppText>
                </Pressable>
              ) : (
                <Image source={photoSource(photoRenditionUrl(item.url, 1280), token)} contentFit="cover" style={StyleSheet.absoluteFill}
                  priority={photoIndex === 0 ? 'high' : 'low'}
                  cachePolicy={listing.status === 'approved' ? 'disk' : 'none'}
                  accessibilityLabel={item.alt || `${listing.title}, photo ${photoIndex + 1}`}
                  onError={() => setFailed(current => [...current, item.id])} />
              )}
            </View>
          )}
        />
      )}
      {photos.length > 1 && width > 0 && (
        <View style={styles.control}>
          <Pressable accessibilityRole="button" accessibilityLabel="Previous photo"
            onPress={() => go((position + photos.length - 1) % photos.length)} style={styles.arrow}>
            <ChevronLeft size={19} color={colors.white} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={`Photo ${position + 1} of ${photos.length}. Show next photo`}
          onPress={() => go((position + 1) % photos.length)} style={styles.count}>
            <AppText variant="caption" bold style={{ color: colors.white }}>{position + 1} / {photos.length}</AppText>
            <ChevronRight size={15} color={colors.white} />
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { width: '100%', aspectRatio: 1.55, overflow: 'hidden', borderRadius: radii.lg, backgroundColor: colors.surfaceAlt },
  control: { position: 'absolute', right: 10, bottom: 10, flexDirection: 'row', alignItems: 'center',
    borderRadius: radii.pill, backgroundColor: 'rgba(20,20,20,0.76)' },
  arrow: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  count: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingRight: 12, minHeight: 48, minWidth: 48 },
});
