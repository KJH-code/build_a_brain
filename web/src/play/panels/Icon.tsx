const PATHS = {
  list: 'M15 5L8 12L15 19',
  share: 'M12 15V4M8 8L12 4L16 8M5 13V20H19V13',
  minus: 'M6 12H18',
  plus: 'M6 12H18M12 6V18',
  fit: 'M4 9V4H9M15 4H20V9M20 15V20H15M9 20H4V15',
  undo: 'M9 5L4 10L9 15M4 10H14A5 5 0 0 1 14 20H10',
  redo: 'M15 5L20 10L15 15M20 10H10A5 5 0 0 0 10 20H14',
  copy: 'M8 8H20V20H8ZM16 8V4H4V16H8',
  paste: 'M9 4H15V7H9ZM9 5H5V20H19V5H15M9 12H15M9 16H13',
  twin: 'M4 9A4 4 0 1 0 12 9A4 4 0 1 0 4 9M12 15A4 4 0 1 0 20 15A4 4 0 1 0 12 15',
  move: 'M12 3V21M3 12H21M9 6L12 3L15 6M9 18L12 21L15 18M6 9L3 12L6 15M18 9L21 12L18 15',
  reset: 'M5 4V20H19V8L15 4ZM9 11L15 17M15 11L9 17',
  loop: 'M8 14A5 5 0 1 1 16 14M16 14L17 10M16 14L12 13M9 20A3 3 0 1 1 15 20',
  close: 'M6 6L18 18M18 6L6 18',
  check: 'M5 12.5L10 17.5L19 7',
  up: 'M6 15L12 9L18 15',
  down: 'M6 9L12 15L18 9',
  first: 'M6 5V19M19 5L9 12L19 19Z',
  back: 'M17 5L7 12L17 19Z',
  next: 'M7 5L17 12L7 19Z',
  play: 'M7 4L20 12L7 20Z',
  pause: 'M8 5V19M16 5V19',
  fire: 'M4 12H15M11 7L16 12L11 17M20 5V19',
  sound: 'M4 9.5V14.5H8L13 19V5L8 9.5ZM16.5 9A4.5 4.5 0 0 1 16.5 15M19 6.5A8 8 0 0 1 19 17.5',
  mute: 'M4 9.5V14.5H8L13 19V5L8 9.5ZM16.5 9.5L21.5 14.5M21.5 9.5L16.5 14.5',
  select: 'M6 3L18 12L12.5 13L16 20L13 21L10 14.5L6 18Z',
  erase: 'M4 15L13 5L20 11L12 20H8ZM9 9.5L16 15.5M12 20H20',
  neuron: 'M7 12A5 5 0 1 0 17 12A5 5 0 1 0 7 12M12 7V3M16.5 9.5L20 7M16 15L19 19M8 15L5 19M7.5 9.5L4 7',
  delay: 'M2 12H4M20 12H22M4 8H8V16H4ZM10 8H14V16H10ZM16 8H20V16H16ZM8 12H10M14 12H16',
  memory: 'M4 4H20V20H4ZM8 12A4 4 0 1 0 16 12A4 4 0 1 0 8 12',
  input: 'M10 5H12A7 7 0 0 1 12 19H10A9 9 0 0 0 10 5M7 8L3 6M7 12H2M7 16L3 18',
  output: 'M12 2V5M12 19V22M12 5C18 9 18 15 12 19C6 15 6 9 12 5M9.5 10H14.5M9.5 14H14.5',
  tonic: 'M5 12A7 7 0 1 0 19 12A7 7 0 1 0 5 12M9 12A3 3 0 1 0 15 12A3 3 0 1 0 9 12',
} as const

export type IconName = keyof typeof PATHS | 'seed'

export function Icon({ name, size = 22 }: { name: IconName; size?: number }) {
  return (
    <svg
      width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor"
      strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round"
    >
      <path d={PATHS[name === 'seed' ? 'neuron' : name]} />
      {name === 'seed' && <circle cx={12} cy={12} r={2.2} fill="var(--seed)" stroke="none" />}
    </svg>
  )
}
