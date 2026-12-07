import { Platform } from 'react-native'

/**
 * Spread on a decorative `Svg` to keep it out of the accessibility tree: the control around it
 * carries the label. On the web `react-native-svg` hands every prop to the DOM, where `accessible`
 * is no attribute (React warns about it), so there it is `aria-hidden`.
 */
export const decorativeSvg =
  Platform.OS === 'web' ? { 'aria-hidden': true as const } : { accessible: false as const }
