// SPDX-License-Identifier: Apache-2.0
import { expect, test } from 'claude-code/testing'

const PANE = {
  plugin: 'delegation',
  component: 'Pane',
  requestId: 'delegation-agents',
  props: {
    title: 'Agents',
    isFocused: false,
    bodyColumns: 60,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 40 },
    view: {},
  },
} as const

test('a child spawned by a subagent is drawn under its parent, with its cost tier', async ($, on) => {
  on('command.register', () => ({ value: { command: 'agent-tree' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('clock.every', () => ({ value: undefined }))
  let t = 1000
  on('clock.now', () => ({ value: (t += 1000) }))
  // One model from the price table per tier, and one it does not hold, which falls back to its name.
  const runs = [
    { agentId: 'lead0001', model: 'claude-fable-5-2' },
    { agentId: 'impl0002', model: 'claude-sonnet-5-5' },
    { agentId: 'revw0003', model: 'claude-haiku-5-5' },
    { agentId: 'scou0004', model: 'claude-opus-9-9' },
  ]
  let n = 0
  on('agent.spawn', () => runs[n++] ?? { agentId: 'x', model: 'claude-opus-5-5' })
  // The kit fills what a session would stamp on a spawn; the test names only what the mod reads.
  const spawn = (x: { description: string; subagentType: string; parentAgentId?: string }) => $.agent.spawn({ prompt: 'p', ...x } as never)

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await spawn({ description: 'Lead track 3', subagentType: 'general-purpose' })
  await spawn({ description: 'Implement track 3', subagentType: 'delegation:implementer', parentAgentId: 'lead0001' })
  await spawn({ description: 'Review track 3', subagentType: 'delegation:reviewer', parentAgentId: 'lead0001' })
  await spawn({ description: 'Scout the installed API', subagentType: 'delegation:plan-scout' })

  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect((await ui.find({ type: 'Text', text: /^├─$/ }))?.text).toBe('├─')
  expect((await ui.find({ type: 'Text', text: /^└─$/ }))?.text).toBe('└─')
  expect((await ui.find({ type: 'Text', text: /running · 4/ }))?.text).toContain('running · 4')
  await ui.unmount()

  // Order, nesting, family and tier read from each row's alt text: newest root first, children in spawn order.
  const desk = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const alts = (await desk.findAll({ type: 'Svg' })).map(s => String((s as { props?: { alt?: unknown } }).props?.alt ?? ''))
  expect(alts.length).toBe(4)
  expect(alts[0]).toMatch(/^Scout the installed API: reader, opus 9\.9 \(cost \$\$\$\)/)
  expect(alts[1]).toMatch(/^Lead track 3: generic, fable 5\.2 \(cost \$\$\$\$\)/)
  expect(alts[2]).toMatch(/^level 1, Implement track 3: builder, sonnet 5\.5 \(cost \$\$\)/)
  expect(alts[3]).toMatch(/^level 1, Review track 3: reviewer, haiku 5\.5 \(cost \$\)/)
  await desk.unmount()
})

test('pt-BR draws the same pane in Portuguese, and reads the route-work prompt line', { options: { language: 'pt-BR' } }, async ($, on) => {
  on('command.register', () => ({ value: { command: 'agent-tree' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('clock.every', () => ({ value: undefined }))
  on('clock.now', () => ({ value: 1000 }))
  let n = 0
  on('agent.spawn', () => [{ agentId: 'lead0001', model: 'claude-opus-5-5' }, { agentId: 'impl0002', model: 'claude-sonnet-5-5' }][n++] ?? { agentId: 'x', model: 'claude-opus-5-5' })
  const spawn = (x: { prompt: string; description: string; subagentType: string; parentAgentId?: string }) => $.agent.spawn(x as never)

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await spawn({ prompt: 'p', description: 'Lidera a faixa 3', subagentType: 'general-purpose' })
  await spawn({
    prompt: '[route-work] shape=implement model=sonnet effort=medium\n\nImplement it.',
    description: 'Implementa a faixa 3',
    subagentType: 'delegation:implementer',
    parentAgentId: 'lead0001',
  })

  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect((await ui.find({ type: 'Text', text: /rodando · 2/ }))?.text).toContain('rodando · 2')
  expect((await ui.find({ type: 'Text', text: /shape implement/ }))?.text).toContain('effort medium')
  await ui.unmount()

  const desk = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const alts = (await desk.findAll({ type: 'Svg' })).map(s => String((s as { props?: { alt?: unknown } }).props?.alt ?? ''))
  expect(alts[1]).toMatch(/^nível 1, Implementa a faixa 3: construtor, sonnet 5\.5 \(custo \$\$\)/)
  await desk.unmount()
})
