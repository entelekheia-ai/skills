// SPDX-License-Identifier: Apache-2.0
// The Plan run pane and its band. The state file ~/.claude/plan-runs/<session id>.json is written only by
// run-plan's state.sh; this module only reads it.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Question, Run, Track } from '../types'
import { card, clean, joined, look, note, plain, row, section, siteOf, toggle, widget, type Site, type Ui } from './kit'
import { L } from './strings'

const PANE = 'method-plan-run'
// A /clear puts every atom back to its first value and raises no session.start, so that value has to be true of a
// new session: it has no file yet.
const EMPTY: Run = { phase: 'none', plan: '', at: '', tracks: [], questions: [], areLearningsRouted: false }
const run = atom({ plugin: 'method', key: 'run' } as const, EMPTY, { shape: 'run-2' })
const isDoneShown = atom({ plugin: 'method', key: 'isRunDoneShown' } as const, false, { shape: 'run-done-1' })

// ── The state file ──────────────────────────────────────────────────────────

const listOf = (value: unknown): Record<string, unknown>[] =>
  Array.isArray(value) ? value.filter(one => typeof one === 'object' && one !== null) : []

/** `docs/012-plan-034-track-5-the-parser.md` is "The parser". */
export function nameOfFile(path: string): string {
  const stem = (path.split('/').pop() ?? '').replace(/\.md$/, '')
  const words = stem.replace(/^(?:(?:\d{2,}|plan-\d+|track-\w+|t\d+)-)+/i, '').replace(/[-_]+/g, ' ').trim() || stem
  return words.charAt(0).toUpperCase() + words.slice(1)
}

export function parseRun(text: string): Run {
  const file: unknown = JSON.parse(text)
  if (typeof file !== 'object' || file === null || Array.isArray(file)) throw new Error('not a run')
  const { plan, at, tracks: raw, questions, learnings_routed } = file as Record<string, unknown>
  const rows = listOf(raw).map((t, i) => ({
    t,
    name: clean(t.track ?? t.name, 80) || `Track ${i + 1}`,
    status: clean(t.status, 24),
    task: clean(t.task, 400),
  }))
  const isDone = new Map(rows.map(r => [r.name, r.status === 'done']))
  const tracks = rows.map(({ t, name, status, task }): Track => {
    const depends = Array.isArray(t.depends_on) ? t.depends_on.map(d => clean(d, 80)) : []
    // "Track 1 — The parser" carries its own title. A task file names a track only when no other track shares
    // it: one file for a whole plan would give every row the same title.
    const split = /^(.{1,16}?)\s+[—–:-]\s+(.+)$/u.exec(name)
    const isOwn = task !== '' && rows.filter(r => r.task === task).length === 1
    return {
      name,
      title: split?.[2] ?? (isOwn ? nameOfFile(task) : name),
      id: split?.[1] ?? (isOwn ? name : ''),
      status,
      by: clean(t.by, 24),
      commits: Array.isArray(t.commits) ? t.commits.length : 0,
      blockers: depends.filter(d => isDone.get(d) === false),
    }
  })
  return {
    phase: 'active',
    plan: nameOfFile(clean(plan, 400)) || L.title,
    at: /T(\d\d:\d\d)/.exec(clean(at))?.[1] ?? '',
    tracks,
    questions: listOf(questions)
      .filter(q => q.answer == null)
      .map((q): Question => ({ text: clean(q.text, 300) || L.noText, track: clean(q.track, 80) })),
    areLearningsRouted: learnings_routed === true,
  }
}

// Exit 3 is "no file", so that one that cannot be read is told apart from none.
const READ = 'f="$HOME/.claude/plan-runs/$1.json"; [ -e "$f" ] || exit 3; cat "$f"'

async function refreshRun($: EngineInterface): Promise<void> {
  let got: Run = { ...EMPTY, phase: 'unreadable' }
  try {
    // Asked each time: /clear changes the session without another session.start.
    const sid = await $.session.id()
    if (/^[0-9a-f-]{36}$/.test(sid)) {
      const ran = await $.process.run(['sh', '-c', READ, 'sh', sid])
      got = ran.exitCode === 3 ? { ...EMPTY, phase: 'none' } : ran.exitCode === 0 ? parseRun(ran.stdout) : got
    }
  } catch {
    // Said by the pane, with a button that reads again.
  }
  await update($, run, was => (JSON.stringify(was) === JSON.stringify(got) ? was : got))
}

// ── What the pane says, before it is drawn ──────────────────────────────────

type View = { needs: Track[]; now: Track[]; waiting: Track[]; done: Track[]; total: number }

export function viewOf(r: Run): View {
  const v: View = { needs: [], now: [], waiting: [], done: [], total: r.tracks.length }
  for (const t of r.tracks) {
    if (t.status === 'done') v.done.push(t)
    else if (t.status === 'running') v.now.push(t)
    // Parked behind another track, it waits for the track before it waits for the person.
    // One whose question is listed is not listed twice.
    else if (t.status === 'parked' && t.blockers.length === 0) {
      if (!r.questions.some(q => q.track === t.name)) v.needs.push(t)
    }
    else v.waiting.push(t)
  }
  // The file has no end time; its order reversed is the nearest thing to newest first.
  v.done.reverse()
  return v
}
const isOver = (v: View) => v.total > 0 && v.done.length === v.total
/** Something can still move by itself: a track runs, or waits on nothing that is halted. */
function isMoving(v: View): boolean {
  const stuck = new Set(v.waiting.filter(t => t.status === 'halt').map(t => t.name))
  for (let before = -1; before !== stuck.size; ) {
    before = stuck.size
    for (const t of v.waiting) if (t.blockers.some(b => stuck.has(b))) stuck.add(t.name)
  }
  return v.now.length > 0 || v.waiting.some(t => !stuck.has(t.name))
}
const needCount = (r: Run, v: View) => v.needs.length + r.questions.length

const whyWaits = (t: Track) => {
  const [first, ...more] = t.blockers
  if (first !== undefined) return joined(t.id, L.after(first, more.length))
  return joined(t.id, t.status === 'halt' ? L.halt : (L.status[t.status] ?? t.status))
}
const whoRuns = (t: Track) => joined(t.id, t.by, t.commits > 0 && L.commits(t.commits)) || (L.status[t.status] ?? t.status)

// ── The pane ────────────────────────────────────────────────────────────────

function runPane(site: Site, r: Run, isShown: boolean, flip: () => Promise<unknown>) {
  const { Box, Text, Progress } = site.ui
  const v = viewOf(r)
  const alone = v.now.length === 1
  const ended = v.done.map(t => row(site, { id: t.name, status: t.status, title: t.title, right: t.id }))
  const isAll = isOver(v) && r.areLearningsRouted
  return (
    <Box flexDirection="column" rowGap={1}>
      <Box flexDirection="column" rowGap={site.isApp ? 0.4 : 0}>
        <Text weight="semibold" maxLines={2}>{r.plan}</Text>
        {!isOver(v) && v.total > 0 && <Progress label={L.progress} value={v.done.length} max={v.total} valueText={`${v.done.length}/${v.total}`} color="suggestion" />}
        {note(site, joined(v.total === 0 ? L.noTracks : isOver(v) && L.done(v.done.length, v.total), r.at && L.updated(r.at)))}
      </Box>
      {needCount(r, v) > 0 &&
        section(site, `${L.needsYou} · ${needCount(r, v)}`, [
          ...r.questions.map((q, i) => row(site, { id: `question-${i}`, status: 'needs', title: q.text, isLong: true, sub: joined(q.track, L.answer) })),
          ...v.needs.map(t => row(site, { id: t.name, status: t.status, title: t.title, sub: joined(t.id, L.parked) })),
        ], 'warning')}
      {v.now.length > 0 &&
        section(site, `${L.now} · ${v.now.length}`, v.now.map(t =>
          alone
            ? card(site, { status: t.status, title: t.title, sub: whoRuns(t) })
            : row(site, { id: t.name, status: t.status, title: t.title, sub: whoRuns(t) }),
        ))}
      {(v.waiting.length > 0 || (isOver(v) && !r.areLearningsRouted)) &&
        section(site, L.waiting, [
          // Held by another track, it is drawn as waiting whatever its own status: nothing here is the person's to do.
          ...v.waiting.map(t => row(site, { id: t.name, status: t.blockers.length > 0 ? 'waiting' : t.status, title: t.title, sub: whyWaits(t) })),
          isOver(v) && !r.areLearningsRouted && row(site, { id: 'learnings', status: 'runnable', title: L.learnings, sub: L.learningsThen }),
        ])}
      {ended.length > 0 && isAll && section(site, L.ended, ended)}
      {ended.length > 0 && !isAll && (
        <Box flexDirection="column" rowGap={site.isApp ? 0.5 : 0}>
          {toggle(site, 'done', L.finished(ended.length), isShown, flip)}
          {isShown && ended}
        </Box>
      )}
    </Box>
  )
}

function runWidget(site: Site, r: Run) {
  const v = viewOf(r)
  const one = v.now.length === 1 ? v.now[0] : v.now.length === 0 ? v.needs[0] : undefined
  return widget(site, {
    status: one?.status ?? (v.now.length > 1 ? 'running' : isOver(v) ? 'done' : undefined),
    title: one?.title ?? r.plan,
    right: v.total > 0 ? `${v.done.length}/${v.total}` : undefined,
    needs: needCount(r, v),
  })
}

/** What a pane says when it has no document: none, or one that could not be read. */
function phasePane(site: Site, phase: 'none' | 'unreadable', isWidget: boolean, again: () => Promise<unknown>) {
  const { Box, Text, Button } = site.ui
  return (
    <Box flexDirection="column" rowGap={site.isApp ? 0.6 : 0}>
      <Text {...(phase === 'unreadable' ? { color: 'warning' } : { dimColor: true })}>{L[phase]}</Text>
      {phase === 'none' && !isWidget && <Text dimColor>{L.noneThen}</Text>}
      {phase === 'unreadable' && !isWidget && (
        <Box flexDirection="row">
          <Button key="again" label={L.readAgain} onPress={async () => void (await again())} />
        </Box>
      )}
    </Box>
  )
}

// Another plugin of this family may draw the same pane, and a command has one owner: the one that finds its name taken
// draws nothing, so the person never sees two of it.
let isAside = false

async function openRun($: EngineInterface): Promise<void> {
  await refreshRun($)
  try {
    await $.ui.open({ id: PANE, title: L.title, closeOnEscape: true, focus: true })
  } catch {
    $.ui.toast(L.openFailed)
  }
}

/** The band's row while a run can move or needs the person; nothing once what is left is done or halted. */
async function runBand($: EngineInterface, ui: Ui) {
  const r = await read($, run)
  if (r.phase !== 'active') return undefined
  const v = viewOf(r)
  const needs = needCount(r, v)
  if (needs === 0 && !isMoving(v)) return undefined
  const { Box, Text, Button } = ui
  const one = v.now[0] ?? v.needs[0] ?? v.waiting[0]
  const { glyph, color } = look(one?.status ?? '')
  return (
    <Box flexDirection="row" columnGap={1} alignItems="center">
      {needs > 0 && <Box flexShrink={0}><Text color="warning">{L.needYou(needs)}</Text></Box>}
      <Box flexShrink={0}><Text color={color}>{glyph}</Text></Box>
      <Box flexShrink={1} minWidth={0}>
        <Text wrap="truncate-end" maxLines={1}>{one?.title ?? r.plan}{v.now.length > 1 ? ` +${v.now.length - 1}` : ''}</Text>
      </Box>
      <Box flexShrink={0}><Text dimColor tabular>{v.done.length}/{v.total}</Text></Box>
      <Box flexShrink={0}><Button key="run" label={L.open} plain onPress={() => openRun($)} /></Box>
    </Box>
  )
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const started = await next(e)
    try {
      await $.command.register({ name: 'plan-run', description: L.command, immediate: true })
      isAside = false
      await refreshRun($)
    } catch {
      isAside = true
    }
    return started
  })

  // state.sh is the only writer of the file, so the band needs no poll: it is read right after it runs.
  on('tool.call', { tool: 'Bash' }, async ($, e, next) => {
    const ran = await next(e)
    if (!isAside && e.command.includes('state.sh')) await refreshRun($)
    return ran
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey || isAside) return next(e)
    return (await runBand($, $.ui.resolve(e))) ?? next(e)
  }).catch((_, e, next) => next(e))

  on('command.run', { command: 'plan-run' }, async ($, e, next) => {
    if (isAside) return next(e)
    await openRun($)
    return {}
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const site = siteOf($.ui.resolve(e), e.surface)
    const r = await read($, run)
    const isWidget = e.props.placement === 'widget'
    if (r.phase !== 'active') return phasePane(site, r.phase, isWidget, () => refreshRun($))
    if (isWidget) return runWidget(site, r)
    return runPane(site, r, await read($, isDoneShown), () => update($, isDoneShown, was => !was))
  }).catch(async ($, e) => {
    const r = await read($, run)
    if (r.phase !== 'active') return plain($.ui.resolve(e), [L[r.phase]])
    return plain($.ui.resolve(e), [
      r.plan,
      ...r.questions.map(q => `${L.needsYou}: ${q.text}`),
      ...r.tracks.map(t => `${L.status[t.status] ?? t.status}: ${joined(t.title, t.id)}`),
    ])
  })
}
