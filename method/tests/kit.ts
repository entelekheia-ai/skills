// SPDX-License-Identifier: Apache-2.0
// What stands beneath the plugin in every test here: a session, a clock, a surface with panes, and the file the
// pane reads. Every stub is registered before the first `$` call, or the kit refuses it.
import { mock } from 'claude-code/testing'

export const SID = '11111111-2222-3333-4444-555555555555'
export const SURFACES = ['terminal', 'desktop', 'vscode', 'mobile'] as const
export type Surface = (typeof SURFACES)[number]

type Files = { run?: unknown; broken?: boolean }

export function engine(on: any, files: Files = {}) {
  const seen = { runs: [] as string[], opened: [] as any[], commands: [] as any[], open: [] as string[], toasts: [] as string[], files, refuses: false, taken: [] as string[] }
  const out = (exitCode: number, stdout = '') => ({ value: { exitCode, stdout, stderr: '', isStdoutTruncated: false, isStderrTruncated: false } })
  on('command.register', (_: unknown, e: any) => {
    if (seen.taken.includes(e.name)) return { deny: 'another plugin registered it already' }
    seen.commands.push(e)
    return { value: { command: e.name } }
  })
  on('ui.open', (_: unknown, e: any) => {
    if (seen.refuses) throw new Error('no surface')
    seen.opened.push(e)
    seen.open.push(e.id)
    return { value: { isPlaced: true } }
  })
  on('ui.panes', () => ({ value: seen.open.map(id => ({ id, title: id, isShown: true, isFocused: false, isPlaced: true })) }))
  on('ui.toast', (_: unknown, e: any) => {
    seen.toasts.push(e.text)
    return { value: undefined }
  })
  on('session.start', (_: unknown, e: any) => ({ cwd: e.cwd }))
  // The plugin beneath that owns a taken command.
  on('command.run', () => ({ text: 'theirs' }))
  on('session.id', () => ({ value: SID }))
  // A clock the test moves; what each timer asked for is seen on its way down.
  const clock = mock.clock(on)
  on('process.run', (_: unknown, e: any) => {
    const cmd = (e.argv ?? []).join(' ')
    seen.runs.push(cmd)
    const j = files.run
    return j === undefined ? out(3) : out(0, files.broken ? '{"tracks": [' : JSON.stringify(j))
  })
  return Object.assign(seen, { clock })
}

export const begin = ($: any) => $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
const pane = (id: string, placement: string) => ({
  plugin: 'method',
  component: 'Pane',
  requestId: `method-${id}`,
  props: { title: 't', isFocused: false, bodyColumns: 48, placement, scroll: { offset: 0, bodyRows: 40 }, view: {} },
})
export const mount = ($: any, id: 'plan-run', surface: Surface = 'terminal', placement = 'dock') => $.ui.mount({ ...pane(id, placement), surface })
export const mountBand = ($: any, props = {}) => $.ui.mount({ plugin: 'method', component: 'AbovePrompt', props, surface: 'terminal' })

/** Every text drawn, in order; a Button's label and a Progress's words count as text. */
export async function words(ui: any): Promise<string[]> {
  const texts = (await ui.findAll({ type: 'Text' })).map((t: any) => String(t.text ?? ''))
  const labels = (await ui.findAll({ type: 'Button' })).map((b: any) => String(b.props?.label ?? ''))
  const bars = (await ui.findAll({ type: 'Progress' })).map((b: any) => String(b.props?.valueText ?? ''))
  return [...texts, ...labels, ...bars]
}
export async function look($: any, id: 'plan-run', surface: Surface = 'terminal', placement = 'dock') {
  const ui = await mount($, id, surface, placement)
  const all = await words(ui)
  await ui.unmount()
  return all
}
/** The colour of the Text that reads exactly `text`. */
export async function colorOf(ui: any, text: string): Promise<unknown> {
  return (await ui.findAll({ type: 'Text' })).find((t: any) => t.text === text)?.props?.color
}
