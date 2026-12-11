import { expect, test } from 'claude-code/testing'

const PANE = {
  plugin: 'discord-draft',
  component: 'Pane',
  requestId: 'discord-draft',
  props: {
    title: 'Discord · #talk',
    isFocused: true,
    bodyColumns: 50,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 20 },
    view: {},
  },
} as const

const BAND = {
  plugin: 'discord-draft',
  component: 'AbovePrompt',
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: false,
    maxRows: 12,
    bodyColumns: 80,
    scroll: { offset: 0, bodyRows: 12 },
    view: {},
  },
} as const

const HOOK = 'https://discord.com/api/webhooks/123/abc-DEF_1'

test('with no draft the band draws nothing of its own', async ($, on) => {
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /Discord/ })).toBeFalsy()
  await ui.unmount()
})

test('a draft shows in the band above the prompt, and Send there posts it', { options: { webhook_url: HOOK, channel_label: '#team' } }, async ($, on) => {
  const bodies: string[] = []
  on('http.fetch', (_, e) => {
    bodies.push(String(e.init?.body ?? ''))
    return { value: { status: 200, ok: true, headers: {}, text: '{}' } }
  })
  const pane = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await pane.input({ key: 'draft', text: 'PR 143 is approved.', kind: 'change' })
  await pane.unmount()

  for (const surface of ['terminal', 'desktop'] as const) {
    const band = await $.ui.mount({ ...BAND, surface })
    expect(await band.find({ type: 'Text', text: /Discord · #team/ })).toBeTruthy()
    expect(await band.find({ type: 'Text', text: /19 \/ 2000/ })).toBeTruthy()
    await band.unmount()
  }

  const band = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await band.press({ key: 'send' })
  expect(bodies.length).toBe(1)
  expect(JSON.parse(bodies[0] ?? '{}').content).toBe('PR 143 is approved.')
  expect(await band.find({ type: 'Text', text: /Sent to #team/ })).toBeTruthy()
  await band.unmount()
})

test('the band yields to a survey', async $ => {
  const pane = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await pane.input({ key: 'draft', text: 'hello', kind: 'change' })
  await pane.unmount()
  const band = await $.ui.mount({ ...BAND, props: { ...BAND.props, hasSurvey: true }, surface: 'desktop' })
  expect(await band.find({ type: 'Text', text: /Discord/ })).toBeFalsy()
  await band.unmount()
})

// A made-up token in the bot-token shape; no test reaches the network.
const TOKEN = 'MTAwMDAwMDAwMDAwMDAwMDAw.GabCdE.fake-token-for-tests-only_0123456789'
const CHANNEL = '1575536526782111934'
const reply = (status: number, body: unknown) => ({ value: { status, ok: status >= 200 && status < 300, headers: {}, text: JSON.stringify(body) } })
const phut = { id: '111111111111111111', username: 'phut', global_name: 'Phut' }

test('Send first warns about messages written after the draft, and a second press posts', { options: { webhook_url: HOOK, bot_token: TOKEN, channel_id: CHANNEL, channel_label: '#team' } }, async ($, on) => {
  const posts: string[] = []
  let later: unknown[] = []
  on('http.fetch', (_, e) => {
    if (e.init?.method === 'POST') {
      posts.push(String(e.init?.body ?? ''))
      return reply(200, {})
    }
    if (e.url.includes('after=')) return reply(200, later)
    return reply(200, [{ id: '1500000000000000001', type: 0, timestamp: '2026-12-12T00:00:00.000+00:00', content: 'old', author: phut }])
  })
  const r = await $.tool.call({ tool: 'mcp__discord-draft__draft_discord', text: 'merge it?' })
  expect(JSON.stringify(r)).toContain('Newest message in #team')

  later = [
    { id: '1500000000000000003', type: 0, timestamp: '2026-12-12T00:05:00.000+00:00', content: 'wait, do not merge yet', author: phut },
    { id: '1500000000000000002', type: 0, timestamp: '2026-12-12T00:04:00.000+00:00', content: 'mine via webhook', author: { id: '9', username: 'bot' }, webhook_id: '123' },
  ]
  const band = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await band.press({ key: 'send' })
  expect(posts.length).toBe(0)
  expect(await band.find({ type: 'Text', text: /1 new in #team since this draft/ })).toBeTruthy()
  expect(await band.find({ type: 'Text', text: /do not merge yet/ })).toBeTruthy()

  later = []
  await band.press({ key: 'send' })
  expect(posts.length).toBe(1)
  expect(await band.find({ type: 'Text', text: /Sent to #team/ })).toBeTruthy()
  await band.unmount()
})
