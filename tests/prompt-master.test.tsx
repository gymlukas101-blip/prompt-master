import { expect, test } from 'claude-code/testing'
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

// The world beneath the mod: a prompt box held in memory, and a model that
// answers "BETTER: <draft>" or, when `isDown`, an error.
const world = (on: On, start = '') => {
  const state = {
    box: start,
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
  }

  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('command.register', () => ({ value: { command: 'prompt-master' } }))
  on('session.messages', () => ({ value: [] }))
  on('session.model', () => ({ value: 'the-session-model' }))
  on('ui.log', () => ({ value: undefined }))
  on('prompt.read', () => ({
    value: { text: state.box, cursor: state.box.length },
  }))
  on('prompt.fill', (_, e) => {
    state.box = e.text

    return { isFilled: true, text: e.text, cursor: e.text.length }
  })
  on('prompt.submit', (_, e) => ({ text: e.text }))
  on('prompt.paint', (_, e) => {
    state.painted.push(e.decorations.length)

    return {
      value: { isPainted: true, text: state.box, cursor: state.box.length },
    }
  })
  on('tool.call', { tool: 'AskUserQuestion' }, (_, e) => {
    const question = e.questions[0]?.question ?? ''
    state.questions.push(question)

    if (state.pick === undefined) {
      return { deny: 'dismissed' }
    }

    return { result: { questions: e.questions, answers: { [question]: state.pick } } }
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

test('a press rewrites the draft in the box, and Undo puts it back', async ($, on) => {
  const state = world(on)

  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    state.box = '  fix login bug '
    const ui = await $.ui.mount({ ...BAND, surface })

    expect((await ui.find({ key: 'run' }))?.text).toBe("✦ Prompt Master")
    expect(await ui.find({ key: 'undo' })).toBeUndefined()

    await ui.press({ key: 'run' })

    expect(state.box).toBe('BETTER: fix login bug')
    expect(state.asked.at(-1)).toContain('<draft>\nfix login bug\n</draft>')
    expect(await ui.find({ type: 'Text', text: /Review it/ })).toBeDefined()

    await ui.press({ key: 'undo' })

    expect(state.box).toBe('  fix login bug ')
    expect(await ui.find({ key: 'undo' })).toBeUndefined()
    await ui.unmount()
  }
})

test('with nothing to read, a press rewrites nothing, then or later', async ($, on) => {
  const state = world(on)

  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...BAND, surface })

    await ui.press({ key: 'run' })

    // No toggle: the button stays, with a line saying what to do.
    expect(await ui.find({ key: 'run' })).toBeDefined()
    expect(await ui.find({ key: 'off' })).toBeUndefined()
    expect(await ui.find({ type: 'Text', text: /Type your rough prompt/ })).toBeDefined()

    const sent = await $.prompt.submit({ ...TYPED, text: 'make it faster' })

    expect(sent.text).toBe('make it faster')
    expect(state.box).toBe('')
    await ui.unmount()
  }

  expect(state.asked).toEqual([])
})

test('a message is sent as typed after a rewrite, and Undo goes with it', async ($, on) => {
  const state = world(on, 'fix login bug')
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })

  await ui.press({ key: 'run' })
  expect(await ui.find({ key: 'undo' })).toBeDefined()

  const sent = await $.prompt.submit({ ...TYPED, text: state.box })

  expect(sent.text).toBe('BETTER: fix login bug')
  expect(state.asked.length).toBe(1)
  expect(await ui.find({ key: 'undo' })).toBeUndefined()
  await ui.unmount()
})

test('a state an earlier version stored does not bring the toggle back', async ($, on) => {
  const state = world(on)
  on('state.get', (_, e) => ({
    value:
      e.key === 'phase'
        ? { value: 'armed', version: 1 }
        : { value: undefined, version: 0 },
  }))
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })

  expect(await ui.find({ key: 'run' })).toBeDefined()
  expect(await ui.find({ key: 'off' })).toBeUndefined()

  const sent = await $.prompt.submit({ ...TYPED, text: 'make it faster' })

  expect(sent.text).toBe('make it faster')
  expect(state.asked).toEqual([])
  await ui.unmount()
})

test('a rewrite that fails changes nothing', async ($, on) => {
  const state = world(on, 'fix login bug')
  state.isDown = true
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })

  await ui.press({ key: 'run' })

  expect(state.box).toBe('fix login bug')
  // The chosen model, then the session's own, were both asked.
  expect(state.asked.length).toBe(2)
  expect(await ui.find({ type: 'Text', text: /unchanged/ })).toBeDefined()
  expect(await ui.find({ key: 'undo' })).toBeUndefined()

  await ui.unmount()
})

test('a slash command or a long paste in the box is left alone', async ($, on) => {
  const state = world(on, '/review the diff')
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })

  await ui.press({ key: 'run' })

  expect(state.box).toBe('/review the diff')

  const paste = 'x'.repeat(6001)
  state.box = paste
  await ui.press({ key: 'run' })

  expect(state.box).toBe(paste)
  expect(state.asked).toEqual([])
  await ui.unmount()
})

test('a draft edited during the rewrite is not overwritten', async ($, on) => {
  const state = world(on, 'fix login bug')
  state.typedMeanwhile = 'fix login bug on safari'
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })

  await ui.press({ key: 'run' })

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

  expect(await ui.find({ key: 'run' })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /survey/ })).toBeDefined()
  await ui.unmount()
})

const ASKS = 'QUESTIONS\nWho is it for? | Regulars | Tourists\nHow long? | 3 lines | A paragraph'

test('it asks what only the person knows, then rewrites with the answers', async ($, on) => {
  const state = world(on, 'write a post about my coffee shop')
  state.replies = [ASKS]
  state.pick = 'Regulars'
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })

  await ui.press({ key: 'run' })

  expect(state.questions).toEqual(['Who is it for?', 'How long?'])
  expect(state.asked.length).toBe(2)
  expect(state.asked[1]).toContain('<answers>\nWho is it for? Regulars\nHow long? Regulars\n</answers>')
  expect(state.box).toBe('BETTER: write a post about my coffee shop')
  // The draft was struck through while it worked, and cleared after.
  expect(state.painted).toEqual([1, 0])
  await ui.unmount()
})

test('a dismissed question ends the asking and the rewrite goes ahead', async ($, on) => {
  const state = world(on, 'write a post about my coffee shop')
  state.replies = [ASKS]
  const ui = await $.ui.mount({ ...BAND, surface: 'mobile' })

  await ui.press({ key: 'run' })

  expect(state.questions).toEqual(['Who is it for?'])
  expect(state.asked[1]).toContain('gave none')
  expect(state.box).toBe('BETTER: write a post about my coffee shop')
  await ui.unmount()
})

test('with asking switched off, no question is put', { options: { ask: false, format: 'structured' } }, async ($, on) => {
  const state = world(on, 'write a post about my coffee shop')
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })

  await ui.press({ key: 'run' })

  expect(state.questions).toEqual([])
  expect(state.asked.length).toBe(1)
  expect(state.box).toBe('BETTER: write a post about my coffee shop')
  await ui.unmount()
})
