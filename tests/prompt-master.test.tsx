import { expect, mock, test } from 'claude-code/testing'
import type { Mounted } from 'claude-code/testing'
import type { On } from 'claude-code'

const BAND = {
  plugin: 'prompt-master',
  component: 'AbovePrompt',
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: false,
    maxRows: 10,
    bodyColumns: 80,
    scroll: { offset: 0, bodyRows: 10 },
    view: {},
  },
} as const

const USAGE = {
  input_tokens: 0,
  output_tokens: 0,
  cache_creation_input_tokens: 0,
  cache_read_input_tokens: 0,
}

const TYPED = { wait: false, origin: { kind: 'composer' } } as const
const DOWN = { type: 'down', x: 3, y: 1, button: 'left' } as const
const UP = { type: 'up', x: 3, y: 1, button: 'left' } as const
const ASKS =
  'QUESTIONS\nWho is it for? | Regulars | Tourists\nHow long? | 3 lines | A paragraph'

// The world beneath the mod: a prompt box held in memory, and a model that
// answers "BETTER: <draft>" or, when `isDown`, an error.
const world = (on: On, start = '') => {
  const state = {
    box: start,
    // False stands for an app that draws its own box: a read of it comes
    // back empty, and only what the person selected in it can be seen.
    isReadable: true,
    isSelected: false,
    // True stands for an app that will not write over a box holding a draft.
    isGuarded: false,
    copied: [] as string[],
    // What a mod submitted itself, as the person: the review card's Send.
    sentByMod: [] as string[],
    asked: [] as string[],
    isDown: false,
    // What the person types while the model is asked; nothing by default.
    typedMeanwhile: undefined as string | undefined,
    // Replies the model gives first, in order, before its usual one.
    replies: [] as string[],
    // What the person picks in the question dialog; undefined dismisses it.
    pick: undefined as string | undefined,
    questions: [] as string[],
    painted: [] as number[],
    sounds: [] as string[],
    themes: 0,
    clock: mock.clock(on),
    // The question dialog stays open until this resolves; at once by default.
    gate: Promise.resolve(),
  }

  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('command.register', () => ({ value: { command: 'prompt-master' } }))
  on('session.messages', () => ({ value: [] }))
  on('session.model', () => ({ value: 'the-session-model' }))
  on('ui.log', () => ({ value: undefined }))
  on('audio.play', (_, e) => {
    state.sounds.push(e.clip.asset ?? '')

    return { value: undefined }
  })
  on('ui.selection', () => ({
    value: state.isSelected ? { text: state.box } : undefined,
  }))
  on('theme.set', () => {
    state.themes += 1

    return { value: { isDrawn: true, requestId: 'theme' } }
  })
  on('prompt.read', () => ({
    value: state.isReadable
      ? { text: state.box, cursor: state.box.length }
      : { text: '', cursor: 0 },
  }))
  on('ui.copy', (_, e) => {
    state.copied.push(e.text)

    return { value: { isCopied: true } }
  })
  on('prompt.fill', (_, e) => {
    if (state.isGuarded && state.box !== '') {
      return { isFilled: false }
    }

    state.box = e.mode === 'append' ? state.box + e.text : e.text

    return { isFilled: true }
  })
  on('prompt.paint', (_, e) => {
    state.painted.push(e.decorations.length)

    return {
      value: { isPainted: true, text: state.box, cursor: state.box.length },
    }
  })
  on('prompt.submit', (_, e) => {
    if (e.origin.kind === 'plugin') {
      state.sentByMod.push(e.text)
    }

    return { text: e.text }
  })
  on('tool.call', { tool: 'AskUserQuestion' }, async (_, e) => {
    const question = e.questions[0]?.question ?? ''
    state.questions.push(question)
    await state.gate

    if (state.pick === undefined) {
      return { deny: 'dismissed' }
    }

    return {
      result: { questions: e.questions, answers: { [question]: state.pick } },
    }
  })
  on('model.complete', (_, e) => {
    state.asked.push(e.prompt)
    state.box = state.typedMeanwhile ?? state.box

    if (state.isDown) {
      return {
        value: {
          isAnswered: false,
          reason: 'api-error',
          status: 529,
          error: 'overloaded',
          usage: USAGE,
        },
      }
    }

    const scripted = state.replies.shift()

    if (scripted !== undefined) {
      return { value: { isAnswered: true, text: scripted, usage: USAGE } }
    }

    const draft = /<draft>\n([\s\S]*)\n<\/draft>/.exec(e.prompt)?.[1] ?? ''

    return {
      value: { isAnswered: true, text: `BETTER: ${draft}`, usage: USAGE },
    }
  })

  return state
}

test('a click on the drawn button rewrites the draft, and Undo puts it back', async ($, on) => {
  const state = world(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  for (const surface of ['terminal', 'desktop'] as const) {
    state.box = '  fix login bug '
    const ui = await $.ui.mount({ ...BAND, surface })

    expect(await ui.find({ type: 'Client', key: 'pill' })).toBeDefined()
    expect(await ui.find({ key: 'undo' })).toBeUndefined()

    await ui.pointer(DOWN)
    await ui.pointer(UP)
    await state.clock.advance(5)

    expect(state.box).toBe('BETTER: fix login bug')
    expect(state.asked.at(-1)).toContain('<draft>\nfix login bug\n</draft>')
    expect(await ui.find({ type: 'Text', text: /Review it/ })).toBeDefined()

    await ui.press({ key: 'undo' })

    expect(state.box).toBe('  fix login bug ')
    expect(await ui.find({ key: 'undo' })).toBeUndefined()
    await ui.unmount()
  }
})

test('where no module draws, the plain button does the same', async ($, on) => {
  const state = world(on)

  for (const surface of ['vscode', 'mobile'] as const) {
    state.box = 'fix login bug'
    const ui = await $.ui.mount({ ...BAND, surface })

    expect((await ui.find({ key: 'run' }))?.text).toBe('✦ Prompt Master')

    await ui.press({ key: 'run' })
    await state.clock.advance(5)

    expect(state.box).toBe('BETTER: fix login bug')
    await ui.press({ key: 'undo' })
    expect(state.box).toBe('fix login bug')
    await ui.unmount()
  }
})

test('an app that answers no read of its box gets a selected draft rewritten', async ($, on) => {
  const state = world(on, 'write a post about my coffee shop')
  state.isReadable = false
  state.isSelected = true
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })

  await ui.pointer(DOWN)
  await ui.pointer(UP)
  await state.clock.advance(5)

  expect(state.asked.length).toBe(1)
  expect(state.box).toBe('BETTER: write a post about my coffee shop')

  await ui.press({ key: 'undo' })

  expect(state.box).toBe('write a post about my coffee shop')
  await ui.unmount()
})

test('an app whose box cannot be read: click, Enter, and the draft comes back rewritten, unsent', async ($, on) => {
  // The bug: the desktop app's box read empty, so a click did nothing.
  const state = world(on, 'write a post about my coffee shop')
  state.isReadable = false

  for (const surface of ['desktop', 'mobile'] as const) {
    state.box = 'write a post about my coffee shop'
    state.asked = []
    const ui = await $.ui.mount({ ...BAND, surface })

    if (surface === 'desktop') {
      // The desktop draws the button itself, so the click is a pointer's.
      const drawn = ui as Mounted<'desktop', 'AbovePrompt'>
      await drawn.pointer(DOWN)
      await drawn.pointer(UP)
      await state.clock.advance(5)
    } else {
      await ui.press({ key: 'run' })
      await state.clock.advance(5)
    }

    expect(await ui.find({ type: 'Text', text: /Press Enter/ })).toBeDefined()
    expect(state.asked).toEqual([])

    // Enter: the app empties its box and submits the draft.
    const draft = state.box
    state.box = ''
    const sent = await $.prompt.submit({ ...TYPED, text: draft })

    // Nothing reached Claude.
    expect(sent.drop).toContain('caught this draft')
    await state.clock.advance(5)

    expect(state.asked.length).toBe(1)
    expect(state.box).toBe('BETTER: write a post about my coffee shop')
    expect(await ui.find({ type: 'Text', text: /Review it/ })).toBeDefined()

    await ui.press({ key: 'undo' })
    expect(state.box).toBe('write a post about my coffee shop')

    // One catch per click: the next message goes through as typed.
    const next = await $.prompt.submit({ ...TYPED, text: 'thanks' })

    expect(next.text).toBe('thanks')
    await ui.unmount()
  }
})

test('a caught draft is never lost: a rewrite that fails puts it back', async ($, on) => {
  const state = world(on)
  state.isReadable = false
  state.isDown = true
  const ui = await $.ui.mount({ ...BAND, surface: 'mobile' })

  await ui.press({ key: 'run' })
  await state.clock.advance(5)
  const sent = await $.prompt.submit({ ...TYPED, text: 'make it faster' })
  await state.clock.advance(5)

  expect(sent.drop).toBeDefined()
  expect(state.box).toBe('make it faster')
  expect(await ui.find({ type: 'Text', text: /back in the box, unsent/ })).toBeDefined()
  await ui.unmount()
})

test('armed, it lets through what it should not catch, and stands down by itself', async ($, on) => {
  const state = world(on)
  const ui = await $.ui.mount({ ...BAND, surface: 'mobile' })

  await ui.press({ key: 'run' })
  await state.clock.advance(5)

  const command = await $.prompt.submit({
    ...TYPED,
    text: '/compact now',
    command: { name: 'compact', args: 'now' },
  })
  const notice = await $.prompt.submit({
    wait: false,
    origin: { kind: 'task-notification' },
    text: 'The build finished.',
  })

  expect(command.text).toBe('/compact now')
  expect(notice.text).toBe('The build finished.')
  // Still armed for the person's own draft.
  expect(await ui.find({ key: 'off' })).toBeDefined()

  const withImage = await $.prompt.submit({
    ...TYPED,
    text: 'what is in this picture',
    attachments: [{ type: 'image' }],
  })

  expect(withImage.text).toBe('what is in this picture')
  expect(await ui.find({ key: 'run' })).toBeDefined()

  await ui.press({ key: 'run' })
  await state.clock.advance(5)
  await state.clock.advance(120_000)

  expect(await ui.find({ key: 'run' })).toBeDefined()

  const late = await $.prompt.submit({ ...TYPED, text: 'make it faster' })

  expect(late.text).toBe('make it faster')
  expect(state.asked).toEqual([])
  await ui.unmount()
})

test('the field takes a rough prompt too, and closes without rewriting anything', async ($, on) => {
  const state = world(on)

  for (const surface of ['terminal', 'desktop'] as const) {
    state.box = ''
    state.asked = []
    const ui = await $.ui.mount({ ...BAND, surface })

    await ui.pointer(DOWN)
    await ui.pointer(UP)
    await state.clock.advance(5)
    await ui.press({ key: 'type' })

    expect(await ui.find({ type: 'Input', key: 'rough' })).toBeDefined()

    await ui.input({ key: 'rough', text: 'add a pause menu' })
    await state.clock.advance(5)

    expect(state.box).toBe('BETTER: add a pause menu')
    expect(await ui.find({ type: 'Input', key: 'rough' })).toBeUndefined()
    // Nothing stood in the box before, so there is nothing to undo.
    expect(await ui.find({ key: 'undo' })).toBeUndefined()

    state.box = ''
    await ui.pointer(DOWN)
    await ui.pointer(UP)
    await state.clock.advance(5)
    await ui.press({ key: 'type' })
    await ui.press({ key: 'close' })

    const sent = await $.prompt.submit({ ...TYPED, text: 'make it faster' })

    expect(sent.text).toBe('make it faster')
    expect(state.asked.length).toBe(1)
    await ui.unmount()
  }
})

test('a message is sent as typed after a rewrite, and Undo goes with it', async ($, on) => {
  const state = world(on, 'fix login bug')
  const ui = await $.ui.mount({ ...BAND, surface: 'vscode' })

  await ui.press({ key: 'run' })
  await state.clock.advance(5)
  expect(await ui.find({ key: 'undo' })).toBeDefined()

  const sent = await $.prompt.submit({ ...TYPED, text: state.box })

  expect(sent.text).toBe('BETTER: fix login bug')
  expect(state.asked.length).toBe(1)
  expect(await ui.find({ key: 'undo' })).toBeUndefined()
  await ui.unmount()
})

test('a rewrite that fails changes nothing', async ($, on) => {
  const state = world(on, 'fix login bug')
  state.isDown = true
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })

  await ui.pointer(DOWN)
  await ui.pointer(UP)
  await state.clock.advance(5)

  expect(state.box).toBe('fix login bug')
  // The chosen model, then the session's own, were both asked.
  expect(state.asked.length).toBe(2)
  expect(await ui.find({ type: 'Text', text: /Nothing was changed/ })).toBeDefined()
  expect(await ui.find({ key: 'undo' })).toBeUndefined()
  expect(state.sounds).toEqual(['sounds/press.wav', 'sounds/error.wav'])
  await ui.unmount()
})

test('a slash command or a long paste in the box is left alone', async ($, on) => {
  const state = world(on, '/review the diff')
  const ui = await $.ui.mount({ ...BAND, surface: 'mobile' })

  await ui.press({ key: 'run' })
  await state.clock.advance(5)

  expect(state.box).toBe('/review the diff')

  const paste = 'x'.repeat(6001)
  state.box = paste
  await ui.press({ key: 'run' })
  await state.clock.advance(5)

  expect(state.box).toBe(paste)
  expect(state.asked).toEqual([])
  await ui.unmount()
})

test('a draft edited during the rewrite is not overwritten', async ($, on) => {
  const state = world(on, 'fix login bug')
  state.typedMeanwhile = 'fix login bug on safari'
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })

  await ui.pointer(DOWN)
  await ui.pointer(UP)
  await state.clock.advance(5)

  expect(state.box).toBe('fix login bug on safari')
  expect(await ui.find({ type: 'Text', text: /left alone/ })).toBeDefined()
  await ui.unmount()
})

test('the band yields to a survey', async ($, on) => {
  world(on)
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)

    return <Text>survey</Text>
  })
  const ui = await $.ui.mount({
    ...BAND,
    surface: 'desktop',
    props: { ...BAND.props, hasSurvey: true },
  })

  expect(await ui.find({ type: 'Client' })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /survey/ })).toBeDefined()
  await ui.unmount()
})

test('read, ask, optimize: it asks what only the person knows, then rewrites with the answers', async ($, on) => {
  const state = world(on, 'write a post about my coffee shop')
  state.isReadable = false
  state.isSelected = true
  state.replies = [ASKS]
  state.pick = 'Regulars'
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })

  await ui.pointer(DOWN)
  await ui.pointer(UP)
  await state.clock.advance(5)

  expect(state.questions).toEqual(['Who is it for?', 'How long?'])
  expect(state.asked.length).toBe(2)
  expect(state.asked[1]).toContain(
    '<answers>\nWho is it for? Regulars\nHow long? Regulars\n</answers>',
  )
  expect(state.box).toBe('BETTER: write a post about my coffee shop')
  // The draft was struck through while it worked, and cleared after.
  expect(state.painted).toEqual([1, 0])
  expect(state.sounds).toEqual([
    'sounds/press.wav',
    'sounds/ask.wav',
    'sounds/ask.wav',
    'sounds/done.wav',
  ])
  await ui.unmount()
})

test('a dismissed question ends the asking and the rewrite goes ahead', async ($, on) => {
  const state = world(on, 'write a post about my coffee shop')
  state.replies = [ASKS]
  const ui = await $.ui.mount({ ...BAND, surface: 'mobile' })

  await ui.press({ key: 'run' })
  await state.clock.advance(5)

  expect(state.questions).toEqual(['Who is it for?'])
  expect(state.asked[1]).toContain('gave none')
  expect(state.box).toBe('BETTER: write a post about my coffee shop')
  await ui.unmount()
})

test(
  'asking and sounds switch off',
  { options: { ask: false, sounds: false, format: 'structured' } },
  async ($, on) => {
    const state = world(on, 'write a post about my coffee shop')
    await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
    const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })

    await ui.pointer(DOWN)
    await ui.pointer(UP)
    await state.clock.advance(5)

    expect(state.questions).toEqual([])
    expect(state.asked.length).toBe(1)
    expect(state.box).toBe('BETTER: write a post about my coffee shop')
    expect(state.sounds).toEqual([])
    expect(state.themes).toBe(0)
    await ui.unmount()
  },
)

test('the drawn button moves: a glint crosses it, and it rests when asked for less motion', async ($, on) => {
  world(on)

  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...BAND, surface })
    const frames = new Set<string>()

    for (let step = 0; step < 12; step += 1) {
      frames.add(JSON.stringify(await ui.drawn({ in: 'pill' })))
      await ui.advance(110)
    }

    expect(frames.size).toBeGreaterThan(4)
    expect(await ui.find({ in: 'pill', type: 'Text', text: 'P' })).toBeDefined()

    await ui.setMotionReduced(true)
    await ui.advance(110)
    const still = JSON.stringify(await ui.drawn({ in: 'pill' }))
    await ui.advance(550)

    expect(JSON.stringify(await ui.drawn({ in: 'pill' }))).toBe(still)
    await ui.unmount()
  }
})

test('a question that waits on the person outlasts no handler, and the band points at it', async ($, on) => {
  // The bug: the field's handler awaited the rewrite, a question kept it past
  // its ten seconds, and the engine dropped it.
  const state = world(on)
  state.replies = [ASKS]
  state.pick = 'Regulars'
  let answer = () => {}
  state.gate = new Promise<void>(resolve => {
    answer = resolve
  })
  const ui = await $.ui.mount({ ...BAND, surface: 'mobile' })

  await ui.press({ key: 'run' })
  await ui.press({ key: 'type' })
  // The handler is back at once; the rewrite runs behind it, on the clock.
  await ui.input({ key: 'rough', text: 'write a post about my coffee shop' })
  const settled = state.clock.advance(5)
  let pointer = undefined

  for (let tries = 0; tries < 200 && pointer === undefined; tries += 1) {
    pointer = await ui.find({ type: 'Text', text: /has a question for you/ })
  }

  expect(pointer).toBeDefined()
  expect(state.box).toBe('')

  answer()
  await settled

  expect(state.questions.length).toBe(2)
  expect(state.box).toBe('BETTER: write a post about my coffee shop')
  expect(await ui.find({ key: 'run' })).toBeDefined()
  await ui.unmount()
})

test('a rewrite the app will not put in its box is shown for review, never lost and never sent unread', async ($, on) => {
  // The bug: the box held a draft, the app refused the write, and the rewrite
  // was left as a grey line in the transcript.
  const state = world(on, 'my own half-typed draft')
  state.isReadable = false
  state.isGuarded = true

  for (const surface of ['vscode', 'mobile'] as const) {
    state.box = 'my own half-typed draft'
    const ui = await $.ui.mount({ ...BAND, surface })

    await ui.press({ key: 'run' })
    await state.clock.advance(5)
    await ui.press({ key: 'type' })
    await ui.input({ key: 'rough', text: 'add a pause menu' })
    await state.clock.advance(5)

    // The box is untouched, and the rewrite is on the card.
    expect(state.box).toBe('my own half-typed draft')
    expect(await ui.find({ type: 'Text', text: 'BETTER: add a pause menu' })).toBeDefined()
    expect(state.sentByMod).toEqual([])

    await ui.press({ key: 'copy' })
    expect(state.copied.at(-1)).toBe('BETTER: add a pause menu')

    // The box still holds a draft: it is refused again, and says what to do.
    await ui.press({ key: 'box' })
    expect(await ui.find({ type: 'Text', text: /would not take it/ })).toBeDefined()

    state.box = ''
    await ui.press({ key: 'box' })
    expect(state.box).toBe('BETTER: add a pause menu')
    expect(await ui.find({ key: 'send' })).toBeUndefined()
    await ui.unmount()
  }
})

test('Send it on the review card sends the rewrite as the person, and Discard sends nothing', async ($, on) => {
  const state = world(on, 'a draft in the box')
  state.isReadable = false
  state.isGuarded = true
  const ui = await $.ui.mount({ ...BAND, surface: 'mobile' })

  for (const key of ['send', 'discard'] as const) {
    await ui.press({ key: 'run' })
    await state.clock.advance(5)
    await ui.press({ key: 'type' })
    await ui.input({ key: 'rough', text: 'add a pause menu' })
    await state.clock.advance(5)
    await ui.press({ key })

    expect(await ui.find({ key: 'run' })).toBeDefined()
  }

  expect(state.sentByMod).toEqual(['BETTER: add a pause menu'])
  expect(state.box).toBe('a draft in the box')
  await ui.unmount()
})

test('the plain button moves too: a glint crosses it after a press, then it rests', async ($, on) => {
  const state = world(on)
  const ui = await $.ui.mount({ ...BAND, surface: 'mobile' })
  const still = JSON.stringify(await ui.drawn())

  await ui.press({ key: 'run' })
  await ui.press({ key: 'off' })
  const frames = new Set<string>()

  for (let step = 0; step < 8; step += 1) {
    await state.clock.advance(130)
    frames.add(JSON.stringify(await ui.drawn()))
  }

  expect(frames.size).toBeGreaterThan(4)

  // The sweep ends by itself, and the button stands as it did.
  await state.clock.advance(130 * 30)
  await ui.press({ key: 'run' })
  await ui.press({ key: 'off' })
  await state.clock.advance(130 * 30)
  const settled = JSON.stringify(await ui.drawn())
  await state.clock.advance(130 * 5)

  expect(JSON.stringify(await ui.drawn())).toBe(settled)
  expect(still.length).toBeGreaterThan(0)
  await ui.unmount()
})

test('in a cloud session the drawn button cannot load, and the orange button stands in', async ($, on) => {
  world(on, 'fix login bug')
  // What the mod keeps once the desktop app reports the module did not load.
  on('state.get', (_, e) => ({
    value:
      e.key === 'isPlain'
        ? { value: true, version: 1 }
        : { value: undefined, version: 0 },
  }))
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })

  expect(await ui.find({ type: 'Client' })).toBeUndefined()
  expect((await ui.find({ type: 'Button', key: 'run' }))?.text).toContain('Prompt Master')
  await ui.unmount()
})
