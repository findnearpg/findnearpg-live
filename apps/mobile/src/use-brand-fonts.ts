import { useFonts } from 'expo-font';
import { brandFonts } from './brand-fonts';

export function useBrandFonts() {
  return useFonts(brandFonts);
}
