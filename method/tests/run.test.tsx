// SPDX-License-Identifier: Apache-2.0
import { expect, test } from 'claude-code/testing'

import { begin, colorOf, engine, look, mount, mountBand, words, SURFACES } from './kit'

const RUN = {
  plan: 'project/plans/039-the-new-parser.md',
  at: '2026-12-10T22:07:51-0300',
  tracks: [
    { track: 'Track 1', status: 'done', task: 'project/tasks/020-the-grammar.md', commits: ['a', 'b'] },
    { track: 'Track 2', status: 'running', by: 'implementer', task: 'project/tasks/021-the-reader.md', depends_on: ['Track 1'] },
    { track: 'Track 3', status: 'runnable', task: 'project/tasks/022-the-writer.md', depends_on: ['Track 2'] },
  ],
}
const withTracks = (...tracks: unknown[]) => ({ ...RUN, tracks })

test('the track that runs is in evidence under its own name, what waits says for what, and what is done is counted', async ($, on) => {
  engine(on, { run: RUN })
  await begin($)
  const all = await look($, 'plan-run')
  expect(all).toContain('The new parser')
  expect(all).toContain('1/3')
  expect(all).toContain('The reader')
  expect(all).toContain('Track 3 · after Track 2')
  expect(all).toContain('Show 1 finished track')
  expect(all).not.toContain('The grammar')
  const band = await mountBand($)
  expect(await words(band)).toEqual(expect.arrayContaining(['The reader', '1/3', 'Open plan run']))
  await band.unmount()
})

test('tracks that share one task file keep names that tell them apart', async ($, on) => {
  const task = 'project/tasks/007-one-file.md'
  engine(on, { run: withTracks({ track: 'Track 1', status: 'running', task }, { track: 'Track 2 — The lexer', status: 'runnable', task }) })
  await begin($)
  const all = await look($, 'plan-run')
  expect(all).toContain('Track 1')
  expect(all).toContain('The lexer')
  expect(all).not.toContain('One file')
})

test('a parked track needs the person, unless another track holds it; a halted one is paused, not failed', async ($, on) => {
  engine(on, { run: withTracks({ track: 'A', status: 'done' }, { track: 'B', status: 'parked', depends_on: ['A'] }, { track: 'C', status: 'parked', depends_on: ['B'] }, { track: 'D', status: 'halt' }) })
  await begin($)
  const ui = await mount($, 'plan-run')
  const all = await words(ui)
  expect(all).toContain('Needs you · 1')
  expect(all).toContain("parked, see the plan's open questions")
  expect(all).toContain('after B')
  expect(all).toContain("halted, see the run's report")
  expect(await colorOf(ui, '⏸')).toBe('inactive')
  // One `?` only: the track held by another is drawn as waiting.
  expect(all.filter(t => t === '?').length).toBe(1)
  expect(all).not.toContain('✕')
  await ui.unmount()
  const band = await mountBand($)
  expect(await words(band)).toContain('1 needs you')
  await band.unmount()
})

test('a status this version does not know waits with its own word, in a neutral colour', async ($, on) => {
  engine(on, { run: withTracks({ track: 'A', status: 'sleeping' }) })
  await begin($)
  const ui = await mount($, 'plan-run')
  expect(await words(ui)).toContain('sleeping')
  expect(await colorOf(ui, '·')).toBe('inactive')
  await ui.unmount()
})

test('a finished run shows its tracks and no band; one with learnings left says so', async ($, on) => {
  const seen = engine(on, { run: { ...withTracks({ track: 'A', status: 'done' }, { track: 'B', status: 'done' }), learnings_routed: true } })
  await begin($)
  expect(await look($, 'plan-run')).toEqual(expect.arrayContaining(['2 of 2 tracks done · updated 22:07', 'A', 'B']))
  const band = await mountBand($)
  expect((await words(band)).length).toBe(0)
  await band.unmount()
  seen.files.run = withTracks({ track: 'A', status: 'done' })
  await $.command.run({ command: 'plan-run', args: '' } as never)
  expect(await look($, 'plan-run')).toContain('Write down what the run taught')
})

test('none, unreadable and a run with no track differ in words', async ($, on) => {
  const seen = engine(on, {})
  // Before any read, which is also what a /clear leaves: true of a new session, and no wait that never ends.
  expect(await look($, 'plan-run')).toContain('No plan run in this session.')
  await begin($)
  expect(await look($, 'plan-run')).toContain('No plan run in this session.')
  seen.files.run = RUN
  seen.files.broken = true
  await $.command.run({ command: 'plan-run', args: '' } as never)
  const ui = await mount($, 'plan-run')
  expect(await words(ui)).toContain("The run's state file could not be read.")
  seen.files.broken = false
  seen.files.run = withTracks()
  await ui.press({ key: 'again' })
  expect((await words(ui)).some(t => t.startsWith('no tracks yet'))).toBe(true)
  await ui.unmount()
})

test('the minimized pane names the track that runs and how far the run is', async ($, on) => {
  engine(on, { run: RUN })
  await begin($)
  expect(await look($, 'plan-run', 'desktop', 'widget')).toEqual(['●', 'The reader', '1/3'])
})

test('a survey keeps the band, and a pane that cannot open says so', async ($, on) => {
  const seen = engine(on, { run: RUN })
  await begin($)
  const survey = await mountBand($, { hasSurvey: true })
  expect((await words(survey)).length).toBe(0)
  await survey.unmount()
  seen.refuses = true
  const band = await mountBand($)
  await band.press({ key: 'run' })
  expect(seen.toasts).toEqual(['The pane could not be opened.'])
  await band.unmount()
})

test('the band goes when what is left is halted or held by a halted track, and stays while a track can move', async ($, on) => {
  const seen = engine(on, { run: withTracks({ track: 'A', status: 'halt' }, { track: 'B', status: 'runnable', depends_on: ['A'] }, { track: 'C', status: 'runnable', depends_on: ['B'] }) })
  await begin($)
  let band = await mountBand($)
  expect((await words(band)).length).toBe(0)
  await band.unmount()
  seen.files.run = withTracks({ track: 'A', status: 'halt' }, { track: 'B', status: 'runnable' })
  await $.command.run({ command: 'plan-run', args: '' } as never)
  band = await mountBand($)
  expect(await words(band)).toContain('Open plan run')
  await band.unmount()
})

test('an open question is read in full, once, with the track it holds; an answered one is gone', async ($, on) => {
  const long = 'Should the reader accept a trailing comma, as the old one did, or refuse it as the grammar says it must?'
  const questions = [
    { text: long, track: 'A', options: ['accept', 'refuse'], recommend: 'refuse', answer: null },
    { text: 'Settled already?', track: 'B', answer: 'yes' },
  ]
  engine(on, { run: { ...withTracks({ track: 'A', status: 'parked' }, { track: 'B', status: 'runnable' }), questions } })
  await begin($)
  const all = await look($, 'plan-run')
  expect(all).toContain('Needs you · 1')
  expect(all).toContain(long)
  expect(all).toContain('A · answer it in this session')
  expect(all).not.toContain('Settled already?')
})

test('the state file is outside text: no control or bidirectional character is drawn on any surface', async ($, on) => {
  engine(on, { run: withTracks({ track: 'Track 1\u202e\u001b[31m\nnow', status: 'running' }) })
  await begin($)
  for (const surface of SURFACES) {
    const all = (await look($, 'plan-run', surface)).join('|')
    expect(/[\u001b\u202e\n]/.test(all)).toBe(false)
    expect(all).toContain('Track 1 [31m now')
  }
})

test('with its command held by another plugin the mod draws no band', async ($, on) => {
  const seen = engine(on, { run: RUN })
  seen.taken.push('plan-run')
  await begin($)
  const band = await mountBand($)
  expect((await words(band)).length).toBe(0)
  await band.unmount()
  expect((await $.command.run({ command: 'plan-run', args: '' } as never) as { text?: string }).text).toBe('theirs')
  expect(seen.opened).toEqual([])
})
