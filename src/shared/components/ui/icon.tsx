import type { ColorValue } from 'react-native'
import Svg, { Circle, Path, Rect } from 'react-native-svg'

import { decorativeSvg } from './decorative-svg'

/** Icons from the Media kit (Ícones): 1.8 px stroke on a 24 grid, rounded ends. */
const ICONS = {
  home: <Path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  today: (
    <>
      <Circle cx={12} cy={12} r={9} />
      <Path d="M12 7v5l3 2" />
    </>
  ),
  people: (
    <>
      <Circle cx={9} cy={8} r={3.5} />
      <Path d="M2.5 20c1-3.5 3.6-5.5 6.5-5.5s5.5 2 6.5 5.5M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.8c1.7.8 2.9 2.6 3.5 5.2" />
    </>
  ),
  back: <Path d="M15 5l-7 7 7 7" />,
  plus: <Path d="M12 5v14M5 12h14" />,
  close: <Path d="M6 6l12 12M18 6 6 18" />,
  chevronDown: <Path d="m6 9 6 6 6-6" />,
  chevronUp: <Path d="m6 15 6-6 6 6" />,
  chevronRight: <Path d="m9 6 6 6-6 6" />,
  check: <Path d="M5 12.5l4.5 4.5L19 7.5" />,
  calendar: (
    <Path d="M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1M4 10h16M8 3v4M16 3v4" />
  ),
  place: (
    <>
      <Path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" />
      <Circle cx={12} cy={9.5} r={2.5} />
    </>
  ),
  search: (
    <>
      <Circle cx={11} cy={11} r={7} />
      <Path d="m20 20-4-4" />
    </>
  ),
  alert: (
    <>
      <Circle cx={12} cy={12} r={9} />
      <Path d="M12 8v5M12 16h.01" />
    </>
  ),
  phone: (
    <Path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" />
  ),
  edit: <Path d="M4 20h4L19 9l-4-4L4 16z" />,
  order: <Path d="M8 4v16M8 4 4 8M8 4l4 4M16 20V4M16 20l-4-4M16 20l4-4" />,
  /** Filled dots (D-Ordenar): the handle a row is dragged by. */
  drag: (
    <>
      {[6, 12, 18].flatMap((y) =>
        [9, 15].map((x) => <Circle key={`${x}-${y}`} cx={x} cy={y} r={0.7} />),
      )}
    </>
  ),
  block: (
    <>
      <Circle cx={12} cy={12} r={9} />
      <Path d="M8 8l8 8" />
    </>
  ),
  lock: (
    <>
      <Rect x={5} y={11} width={14} height={9} rx={2} />
      <Path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </>
  ),
  offline: (
    <Path d="M2 8.5a15 15 0 0 1 20 0M5.5 12a10 10 0 0 1 13 0M9 15.5a5 5 0 0 1 6 0M12 19h.01M3 3l18 18" />
  ),
  trash: <Path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />,
  car: <Path d="M5 17h14M6 17l1.5-6h9L18 17M6 17v2.5M18 17v2.5M8 11l1-3h6l1 3" />,
  flight: (
    <Path d="M2.5 19.5h19M5.5 15.5 3 9.5l2-.5 3 3 4.5-1.5L9 3.5l2.5-.5 6 6.5 3.5-1c1-.3 2 .3 2 1.3s-.7 1.7-1.7 2L6.5 16z" />
  ),
}

export type IconName = keyof typeof ICONS

type Props = { name: IconName; color: ColorValue; size?: number; strokeWidth?: number }

/** A decorative icon: the control around it carries the accessibility label. */
export function Icon({ name, color, size = 24, strokeWidth = 1.8 }: Props) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...decorativeSvg}
    >
      {ICONS[name]}
    </Svg>
  )
}
