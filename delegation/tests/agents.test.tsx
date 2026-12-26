// SPDX-License-Identifier: Apache-2.0
import { expect, test } from 'claude-code/testing'

import { begin, colorOf, engine, look, mount, mountBand, spawn, SURFACES, words } from './kit'

test('a child stands under its parent, a generic agent that spawns others is a lead, and prices come from its own table', async ($, on) => {
  engine(on, ['claude-fable-5-2', 'claude-sonnet-5-6', 'claude-haiku-5-5', 'claude-opus-9-9'])
  await begin($)
  await spawn($, { description: 'Lead track 3', subagentType: 'general-purpose' })
  await spawn($, { description: 'Implement track 3', subagentType: 'delegation:implementer', parentAgentId: 'agent0' })
  await spawn($, { description: 'Review track 3', subagentType: 'delegation:reviewer', parentAgentId: 'agent0' })
  await spawn($, { description: 'Scout the installed API', subagentType: 'delegation:plan-scout' })

  const all = await look($, 'agents')
  const order = ['Scout the installed API', 'Lead track 3', 'Implement track 3', 'Review track 3'].map(t => all.indexOf(t))
  expect([...order].sort((a, b) => a - b)).toEqual(order)
  expect(order.includes(-1)).toBe(false)
  expect(all).toContain('Now · 4')

  const desk = await mount($, 'agents', 'desktop')
  const figures = (await desk.findAll({ type: 'Svg' })).map((s: any) => s.props.alt)
  expect(figures).toEqual(['reader · opus 9.9 · running', 'lead · fable 5.2 · running', 'builder · sonnet 5.6 · running', 'reviewer · haiku 5.5 · running'])
  await desk.unmount()
})

test('a figure is the same source at every tick, and no words are inside it', async ($, on) => {
  const seen = engine(on)
  await begin($)
  await spawn($, { description: 'Find it', subagentType: 'Explore' })
  const source = async () => {
    const ui = await mount($, 'agents', 'desktop')
    const s = (await ui.findAll({ type: 'Svg' })).map((x: any) => String(x.props.source))
    await ui.unmount()
    return s
  }
  const before = await source()
  await seen.clock.advance(61_000)
  expect((await look($, 'agents')).some(t => t.startsWith('1m0'))).toBe(true)
  const after = await source()
  expect(before.length).toBe(1)
  expect(after).toEqual(before)
  expect(before[0]).not.toContain('<text')
})

test('an agent on another model than asked needs the person: first in the pane, in the band until hidden', async ($, on) => {
  engine(on, ['claude-sonnet-5-6', 'claude-fable-5-2'])
  await begin($)
  await spawn($, { prompt: '[route-work] shape=implement model=sonnet\n\nDo it.', description: 'Implement it', subagentType: 'delegation:implementer' })
  let band = await mountBand($)
  expect((await words(band)).some(t => t.includes('asked for'))).toBe(false)
  await band.unmount()

  await spawn($, { prompt: '[route-work] shape=locate model=haiku\n\nFind it.', description: 'Find the parser', subagentType: 'Explore' })
  const all = await look($, 'agents')
  expect(all.indexOf('Needs you · 1')).toBeLessThan(all.indexOf('Now · 1'))
  expect(all).toContain('asked for haiku, runs on fable 5.2')

  band = await mountBand($)
  expect(await words(band)).toContain('Find the parser: asked for haiku, runs on fable 5.2')
  await band.press({ key: 'hide' })
  expect((await words(band)).some(t => t.includes('asked for'))).toBe(false)
  await band.unmount()
})

test('what ended well folds away, and what ended badly stays in view and says how', async ($, on) => {
  engine(on)
  await begin($)
  for (const description of ['Good one', 'Broken one', 'Aborted one', 'Live one']) await spawn($, { description, subagentType: 'Explore' })
  const end = (agentId: string, reason: string) => $.turn.complete({ agentId, reason, text: '' } as never)
  await end('agent0', 'answer')
  await end('agent1', 'error')
  await end('agent2', 'aborted')

  const ui = await mount($, 'agents')
  let all = await words(ui)
  expect(all).toContain('Good one')
  expect(all).toContain('Hide 1 finished agent')
  expect(all.some(t => t.startsWith('ended without an answer'))).toBe(true)
  expect(all.some(t => t.startsWith('was stopped'))).toBe(true)
  expect(await colorOf(ui, '✕')).toBe('error')
  expect(await colorOf(ui, '■')).toBe('warning')
  await ui.press({ key: 'done' })
  all = await words(ui)
  expect(all).not.toContain('Good one')
  expect(all).toContain('Broken one')
  expect(all).toContain('Show 1 finished agent')
  await ui.unmount()
})

test('agents that ended well keep their figures, and the list folds with none running', async ($, on) => {
  engine(on)
  await begin($)
  await spawn($, { description: 'Good one', subagentType: 'Explore' })
  await $.turn.complete({ agentId: 'agent0', reason: 'answer', text: '' } as never)
  const ui = await mount($, 'agents', 'desktop')
  const count = async () => (await ui.findAll({ type: 'Svg' })).length
  expect(await words(ui)).toContain('Good one')
  expect(await count()).toBe(1)
  await ui.press({ key: 'done' })
  expect(await words(ui)).not.toContain('Good one')
  expect(await count()).toBe(0)
  await ui.unmount()
})

test('a brief is outside text: no control or bidirectional character is drawn on any surface', async ($, on) => {
  engine(on)
  await begin($)
  await spawn($, { description: 'Find\u202e it\u001b[31m\nnow', subagentType: 'Explore' })
  for (const surface of SURFACES) {
    const all = (await look($, 'agents', surface)).join('|')
    expect(/[\u001b\u202e\n]/.test(all)).toBe(false)
    expect(all).toContain('Find it [31m now')
  }
})

test('the minimized pane says one thing and holds no button; an empty one says so', async ($, on) => {
  engine(on)
  await begin($)
  expect(await look($, 'agents', 'desktop', 'widget')).toEqual(['No subagents in this session yet.'])
  await spawn($, { description: 'Find it', subagentType: 'Explore' })
  const ui = await mount($, 'agents', 'desktop', 'widget')
  expect(await words(ui)).toContain('Find it')
  expect((await ui.findAll({ type: 'Button' })).length).toBe(0)
  await ui.unmount()
})

test('pt-BR draws the pane in Portuguese', { options: { language: 'pt-BR' } }, async ($, on) => {
  const seen = engine(on)
  await begin($)
  await spawn($, { prompt: '[route-work] shape=implement model=opus effort=medium\n\nx', description: 'Implementa a faixa 3', subagentType: 'delegation:implementer' })
  const all = await look($, 'agents')
  expect(all).toContain('Agora · 1')
  expect(all).toContain('construtor · opus 5.6 · medium')
  expect(seen.commands.every(c => c.immediate === true)).toBe(true)
})

test('the only agent that runs shows its context as a level, its cost and its steps; a model with no price shows neither', async ($, on) => {
  engine(on, ['claude-opus-5-6', 'claude-opus-9-9'])
  await begin($)
  const step = async (agentId: string, model: string) => {
    for await (const _ of $.turn.step({ agentId, model, messages: [] } as never) as never as AsyncIterable<unknown>);
  }
  await spawn($, { description: 'Priced', subagentType: 'Explore' })
  await step('agent0', 'claude-opus-5-6')
  let all = await look($, 'agents', 'desktop')
  expect(all).toContain('context 31%')
  expect(all).toContain('≈$0.26 · 310k tokens · 1 step')
  await $.turn.complete({ agentId: 'agent0', reason: 'answer', text: '' } as never)
  await spawn($, { description: 'Unpriced', subagentType: 'Explore' })
  await step('agent1', 'claude-opus-9-9')
  all = await look($, 'agents', 'desktop')
  expect(all).toContain('310k tokens · 1 step')
  expect(all.some(t => t.startsWith('context'))).toBe(false)
})

test('with its command held by another plugin the mod draws no pane of its own accord and no band', async ($, on) => {
  const seen = engine(on, ['claude-opus-5-6'])
  seen.taken.push('agent-tree')
  await begin($)
  await spawn($, { prompt: '[route-work] shape=locate model=haiku\n\nFind it.', description: 'Find it', subagentType: 'Explore' })
  expect(seen.opened).toEqual([])
  const band = await mountBand($)
  expect((await words(band)).length).toBe(0)
  await band.unmount()
  expect((await $.command.run({ command: 'agent-tree', args: '' } as never) as { text?: string }).text).toBe('theirs')
  expect(seen.opened).toEqual([])
})
