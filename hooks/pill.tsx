import type { ClientModule } from 'claude-code'

// The Prompt Master button, drawn where a surface runs a module of the mod's:
// an outlined orange pill with a glint that crosses its label, a star that
// twinkles, a lift under the pointer, a flash on the click and a shimmer while
// the rewrite is in flight. A click posts "press" to the hooks module.

type Props = { isWorking: boolean }
type State = { frame: number; isOver: boolean; isDown: boolean; flash: number }

const ORANGE = '#D97757'
const BRIGHT = '#F6B39A'
const WHITE = '#FFF4EC'
const DEEP = '#B4553A'
const STARS = ['✦', '✦', '✦', '✧', '✶', '✧']
const SPIN = ['✦', '✶', '✷', '✸', '✷', '✶']
const START: State = { frame: 0, isOver: false, isDown: false, flash: 0 }
// The instances whose clock and pointer are already started.
const started = new WeakSet<object>()

const Pill: ClientModule<Props, State> = (props, surface) => {
  const { Box, Text } = surface.elements
  const state = surface.state ?? START

  if (!started.has(surface)) {
    // Started once: the frame clock, and the pointer.
    started.add(surface)
    surface.every(110, () => {
      const now = surface.state ?? START

      if (surface.isMotionReduced || !surface.isWindowFocused) {
        if (now.flash > 0) {
          surface.setState({ ...now, flash: 0 })
        }

        return
      }

      surface.setState({
        ...now,
        frame: now.frame + 1,
        flash: Math.max(0, now.flash - 1),
      })
    })
    surface.onPointer(event => {
      const now = surface.state ?? START

      if (event.type === 'enter' || event.type === 'move') {
        if (!now.isOver) {
          surface.setState({ ...now, isOver: true })
        }
      } else if (event.type === 'leave') {
        surface.setState({ ...now, isOver: false, isDown: false })
      } else if (event.type === 'down' && event.button === 'left') {
        surface.setState({ ...now, isOver: true, isDown: true })
      } else if (event.type === 'up' && now.isDown) {
        surface.setState({ ...now, isDown: false, flash: 5 })
        surface.post('press')
      }
    })
  }

  const { frame, isOver, isDown, flash } = state
  const isStill = surface.isMotionReduced
  const label = props.isWorking ? 'Rewriting your prompt' : 'Prompt Master'
  const star = isStill
    ? '✦'
    : props.isWorking
      ? SPIN[frame % SPIN.length]
      : STARS[Math.floor(frame / 3) % STARS.length]
  // A glint three letters wide: it crosses the label every few seconds at
  // rest, and back and forth without a pause while the rewrite is in flight.
  const span = label.length + 6
  const glint = isStill
    ? -9
    : props.isWorking
      ? (frame % span) - 3
      : frame % 46 < span
        ? (frame % 46) - 3
        : -9
  const base = flash > 0 ? WHITE : isOver ? BRIGHT : ORANGE
  const border =
    flash > 0
      ? WHITE
      : isDown
        ? DEEP
        : isOver
          ? BRIGHT
          : props.isWorking && !isStill && frame % 8 < 4
            ? BRIGHT
            : ORANGE
  const dots = props.isWorking
    ? '.'.repeat(isStill ? 3 : 1 + (Math.floor(frame / 3) % 3)).padEnd(3, ' ')
    : ''

  return (
    <Box
      borderStyle="round"
      borderColor={border}
      paddingX={1}
      backgroundColor={isDown ? DEEP : undefined}
    >
      <Text color={flash > 0 ? WHITE : isOver ? WHITE : ORANGE} bold>
        {star}{' '}
      </Text>
      {[...label].map((letter, at) => {
        const near = Math.abs(at - glint)

        return (
          <Text
            color={near === 0 ? WHITE : near === 1 ? BRIGHT : base}
            bold={isOver || near <= 1}
          >
            {letter}
          </Text>
        )
      })}
      {dots !== '' && <Text color={base}>{dots}</Text>}
      {flash > 0 && <Text color={BRIGHT}>{flash % 2 === 0 ? ' ✧' : ' ✦'}</Text>}
    </Box>
  )
}

export default Pill
