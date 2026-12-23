// SPDX-License-Identifier: Apache-2.0
// The Agents pane, its band and the events that feed them: the session's subagents, each under the one that
// spawned it.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, On } from 'claude-code'

import type { AgentRun } from '../types'
import { asLeads, costOf, familyOf, mismatchOf, modelName, priceOf, ROUTING, tierOf, treesOf, type Node, type Usage } from './agents-model'
import { card, clean, fmtCost, fmtTime, fmtTokens, joined, level, note, plain, row, section, siteOf, toggle, widget, type Figure, type Site, type Ui } from './kit'
import { STRINGS, type Strings } from './strings'

const PANE = 'delegation-agents'

const agents = atom({ plugin: 'delegation', key: 'agents' } as const, [] as AgentRun[], { shape: 'agents-1' })
const now = atom({ plugin: 'delegation', key: 'now' } as const, 0, { shape: 'now-1' })
const isDoneOpen = atom({ plugin: 'delegation', key: 'isDoneOpen' } as const, false, { shape: 'done-2' })
// Agents whose mismatch band the person hid; a new mismatch shows the band again.
const hidden = atom({ plugin: 'delegation', key: 'hidden' } as const, [] as string[], { shape: 'hidden-1' })

let L: Strings = STRINGS.en as Strings
let isAutoOpened = false
// Another plugin of this family may draw the same pane, and a command has one owner: the one that finds its name taken
// draws nothing, so the person never sees two of it.
let isAside = false

/** The agents and the clock they are drawn against. */
async function readAgents($: EngineInterface): Promise<{ list: AgentRun[]; at: number }> {
  const list = asLeads(await read($, agents))
  return { list, at: Math.max(await read($, now), ...list.map(a => a.startedAt), 0) }
}

// ── One agent ───────────────────────────────────────────────────────────────

const role = (a: AgentRun) => L.agents.roles[a.family] ?? L.agents.roles.generic ?? a.family
const elapsed = (a: AgentRun, at: number) => fmtTime((a.endedAt ?? at) - a.startedAt)
const contextOf = (a: AgentRun): number | undefined => {
  const window = priceOf(a.model)?.context
  return window && a.contextTokens > 0 ? Math.min(100, Math.round((a.contextTokens / window) * 100)) : undefined
}
const title = (a: AgentRun) => clean(a.description) || clean(a.type)
const who = (a: AgentRun) => joined(role(a), modelName(a.model), a.effort)
const endedBadly = (a: AgentRun) => a.status === 'failed' || a.status === 'stopped'

const figureOf = (a: AgentRun): Figure => ({
  role: a.family,
  tier: tierOf(a.model),
  isRunning: a.status === 'running',
  alt: joined(role(a), modelName(a.model), L.status[a.status]),
})

/** What stands on an agent's second line: what is wrong when something is, who it is while it runs. */
function second(a: AgentRun): { sub?: string; subColor?: 'warning' | 'error' } {
  const asked = mismatchOf(a)
  if (a.status === 'failed') return { sub: joined(L.agents.failed, who(a)), subColor: 'error' }
  if (a.status === 'stopped') return { sub: joined(L.agents.stopped, who(a)), subColor: 'warning' }
  if (asked) return { sub: (a.status === 'running' ? L.agents.wrongModel : L.agents.ranOther)(asked, modelName(a.model)), subColor: 'warning' }
  return a.status === 'running' ? { sub: who(a) } : {}
}

function agentRow(site: Site, a: AgentRun, at: number, depth = 0) {
  const isRunning = a.status === 'running'
  const pct = contextOf(a)
  return row(site, {
    id: a.id,
    status: a.status,
    title: title(a),
    right: isRunning || !a.costUsd ? elapsed(a, at) : `≈${fmtCost(a.costUsd)}`,
    ...second(a),
    subRight: isRunning && pct !== undefined ? L.agents.context(pct) : undefined,
    picture: isRunning || endedBadly(a) ? figureOf(a) : undefined,
    depth,
  })
}

/** The only agent that runs, in evidence: it alone has room for its context, its cost and its steps. */
function agentCard(site: Site, a: AgentRun, at: number) {
  const { Box, Text } = site.ui
  const pct = contextOf(a)
  const asked = mismatchOf(a)
  return card(site, {
    status: a.status,
    title: title(a),
    right: elapsed(a, at),
    sub: who(a),
    picture: figureOf(a),
    children: (
      <Box flexDirection="column" rowGap={site.isApp ? 0.4 : 0}>
        {asked && <Text color="warning">{L.agents.wrongModel(asked, modelName(a.model))}</Text>}
        {pct !== undefined && level(site, pct, L.agents.context(pct))}
        {note(site, joined(a.costUsd > 0 && `≈${fmtCost(a.costUsd)}`, `${fmtTokens(a.tokens)} tokens`, L.agents.steps(a.steps)))}
      </Box>
    ),
  })
}

// ── The pane ────────────────────────────────────────────────────────────────

function agentsPane(site: Site, list: AgentRun[], at: number, isOpen: boolean, flip: () => Promise<unknown>) {
  const { Box, Text } = site.ui
  if (list.length === 0) return <Text dimColor>{L.agents.none}</Text>
  const trees = treesOf(list)
  const isLive = (t: Node[]) => t.some(n => n.a.status === 'running')
  const isWrong = (t: Node[]) => t.some(n => n.a.status === 'running' && mismatchOf(n.a))
  const live = trees.filter(isLive)
  const over = trees.filter(t => !isLive(t))
  // A tree goes whole to the section of what it needs, so a child never leaves its parent.
  const needs = live.filter(isWrong)
  const running = live.filter(t => !isWrong(t))
  const bad = over.filter(t => t.some(n => endedBadly(n.a)))
  const good = over.filter(t => !t.some(n => endedBadly(n.a)))
  const count = (ts: Node[][], isIt: (a: AgentRun) => boolean) => ts.flat().filter(n => isIt(n.a)).length
  const isRunning = (a: AgentRun) => a.status === 'running'
  const alone = count(live, isRunning) === 1
  const rows = (ts: Node[][]) =>
    ts.flat().map(n => (alone && isRunning(n.a) ? agentCard(site, n.a, at) : agentRow(site, n.a, at, n.depth)))
  const cost = list.reduce((n, a) => n + (a.costUsd || 0), 0)
  const other = list.filter(a => mismatchOf(a)).length
  const goodCount = good.flat().length
  // With nothing above it the list of successes is the pane.
  const isAll = live.length === 0 && bad.length === 0
  return (
    <Box flexDirection="column" rowGap={1}>
      {note(site, joined(L.agents.count(list.length), `${fmtTokens(list.reduce((n, a) => n + a.tokens, 0))} tokens`, cost > 0 && `≈${fmtCost(cost)}`, other > 0 && L.agents.otherModel(other)))}
      {needs.length > 0 && section(site, `${L.needsYou} · ${count(needs, a => isRunning(a) && !!mismatchOf(a))}`, rows(needs), 'warning')}
      {running.length > 0 && section(site, `${L.now} · ${count(running, isRunning)}`, rows(running))}
      {bad.length > 0 && section(site, L.ended, rows(bad))}
      {good.length > 0 && isAll && section(site, L.ended, rows(good))}
      {good.length > 0 && !isAll && (
        <Box flexDirection="column" rowGap={site.isApp ? 0.5 : 0}>
          {toggle(site, 'done', L.agents.finished(goodCount), isOpen, flip)}
          {isOpen && rows(good)}
        </Box>
      )}
    </Box>
  )
}

function agentsWidget(site: Site, list: AgentRun[], at: number) {
  const live = list.filter(a => a.status === 'running')
  const wrong = live.filter(a => mismatchOf(a))
  const one = wrong[0] ?? (live.length === 1 ? live[0] : undefined)
  if (list.length === 0) return widget(site, { title: L.agents.none, needs: 0 })
  if (one) return widget(site, { status: one.status, title: title(one), right: elapsed(one, at), needs: wrong.length, picture: figureOf(one) })
  if (live.length > 0) return widget(site, { status: 'running', title: `${L.agents.count(live.length)} · ${L.status.running}`, needs: 0 })
  const bad = list.filter(endedBadly).length
  return bad > 0
    ? widget(site, { status: 'failed', title: `${L.agents.count(bad)} · ${L.status.failed}`, needs: 0 })
    : widget(site, { status: 'done', title: L.agents.allDone, right: `${list.length}`, needs: 0 })
}

/** Opens a pane of this plugin; a surface that cannot is said in a toast. */
async function openPane($: EngineInterface, id: string, paneTitle: string, failure: string, hasFocus = true): Promise<void> {
  try {
    await $.ui.open({ id, title: paneTitle, closeOnEscape: true, ...(hasFocus ? { focus: true as const } : {}) })
  } catch {
    if (hasFocus) $.ui.toast(failure)
  }
}

async function openAgents($: EngineInterface, hasFocus = true) {
  const at = await $.clock.now()
  await update($, now, () => at)
  await openPane($, PANE, L.agents.title, L.openFailed, hasFocus)
}

/**
 * The band's row while a running agent is on another model line than it was asked for: the moment to stop it,
 * before the cost lands. Nothing otherwise.
 */
export async function agentsBand($: EngineInterface, ui: Ui) {
  if (isAside) return undefined
  const hide = await read($, hidden)
  const off = (await read($, agents)).filter(a => a.status === 'running' && mismatchOf(a) && !hide.includes(a.id))
  const first = off[0]
  if (!first) return undefined
  const { Box, Button, Text } = ui
  return (
    <Box flexDirection="row" columnGap={1} alignItems="center">
      <Box flexShrink={0}><Text color="warning">{L.needYou(off.length)}</Text></Box>
      <Box flexShrink={1} minWidth={0}>
        <Text wrap="truncate-end" maxLines={1}>{`${title(first)}: ${L.agents.wrongModel(mismatchOf(first) ?? '', modelName(first.model))}`}</Text>
      </Box>
      <Box flexShrink={0} flexDirection="row" columnGap={1}>
        <Button key="show" label={L.agents.open} plain onPress={() => openAgents($)} />
        <Button key="hide" label={L.agents.dismiss} plain dimColor onPress={async () => void (await update($, hidden, h => [...h, ...off.map(a => a.id)].slice(-200)))} />
      </Box>
    </Box>
  )
}

// ── Events ──────────────────────────────────────────────────────────────────

/** Registers a command that may run during a turn; false when another plugin holds its name. */
async function register($: EngineInterface, name: string, description: string): Promise<boolean> {
  try {
    await $.command.register({ name, description, immediate: true })
    return true
  } catch {
    return false // Thrown past here, it would skip the rest of session.start.
  }
}

/** Registers the command and the clock that ticks running agents; called from the one `session.start` hook. */
export async function startAgents($: EngineInterface) {
  isAside = !(await register($, 'agent-tree', L.agents.command))
  // Reads nothing from outside: it moves the time the running agents are drawn against, and is quiet otherwise.
  $.clock.every(1000, () => void tick($))
}

async function tick($: EngineInterface) {
  if (!(await read($, agents)).some(a => a.status === 'running')) return
  const at = await $.clock.now()
  await update($, now, () => at)
}

async function track($: EngineInterface, e: { prompt: string; parentAgentId?: string; tool_use_id: string; subagentType?: string; description: string }, started: { agentId?: string; model?: string }) {
  const at = await $.clock.now()
  const routing = e.prompt.match(ROUTING)
  const type = e.subagentType || 'general-purpose'
  const run: AgentRun = {
    id: started.agentId ?? e.tool_use_id,
    agentId: started.agentId,
    parentAgentId: e.parentAgentId,
    type,
    family: familyOf(type),
    description: e.description,
    model: started.model,
    shape: routing?.[1],
    askedModel: routing?.[2],
    effort: routing?.[3],
    status: 'running',
    startedAt: at,
    contextTokens: 0,
    tokens: 0,
    steps: 0,
    costUsd: 0,
  }
  await update($, agents, list => [...list.filter(a => a.id !== run.id), run].slice(-100))
  await update($, now, () => at)
  if (isAutoOpened || isAside) return
  isAutoOpened = true
  // Opened unasked, once a session and without the keyboard: a subagent on the wrong model is worth seeing
  // while it can still be stopped.
  void openAgents($, false)
}

export function registerAgents(on: On, language: Strings): void {
  L = language

  on('command.run', { command: 'agent-tree' }, async ($, e, next) => {
    if (isAside) return next(e)
    await openAgents($)
    return {}
  })

  on('agent.spawn', async ($, e, next) => {
    const started = await next(e)
    if (started.deny !== undefined) return started
    // Drawing is a side effect: a failure here must never refuse or change the spawn.
    await track($, e, started).catch(() => undefined)
    return started
  })

  // Each model request of a subagent: live context and tokens.
  on('turn.step', async function* ($, e, next) {
    const result = yield* next(e)
    const agentId = e.agentId
    const usage = result.usage as (Usage & { model?: string }) | undefined
    if (!agentId || !usage) return result
    const model = usage.model || e.model
    const input = (usage.input_tokens || 0) + (usage.cache_read_input_tokens || 0) + (usage.cache_creation_input_tokens || 0)
    await update($, agents, list =>
      list.map((a): AgentRun =>
        a.agentId !== agentId
          ? a
          : {
              ...a,
              model: model || a.model,
              effort: typeof e.effort === 'string' ? e.effort : a.effort,
              status: 'running',
              endedAt: undefined,
              contextTokens: input + (usage.output_tokens || 0),
              tokens: a.tokens + input + (usage.output_tokens || 0),
              steps: a.steps + 1,
              costUsd: (a.costUsd || 0) + costOf(model || a.model, usage),
            },
      ),
    )
    return result
  })

  on('turn.complete', async ($, e, next) => {
    const agentId = e.agentId
    if (agentId) {
      const at = await $.clock.now()
      const status = e.reason === 'answer' ? 'done' : e.reason === 'aborted' ? 'stopped' : 'failed'
      await update($, agents, list => list.map((a): AgentRun => (a.agentId !== agentId ? a : { ...a, status, endedAt: at })))
      await update($, now, () => at)
    }
    return next(e)
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const site = siteOf($.ui.resolve(e), e.surface, L)
    const { list, at } = await readAgents($)
    if (e.props.placement === 'widget') return agentsWidget(site, list, at)
    return agentsPane(site, list, at, await read($, isDoneOpen), () => update($, isDoneOpen, v => !v))
  }).catch(async ($, e) => {
    const { list } = await readAgents($)
    if (list.length === 0) return plain($.ui.resolve(e), [L.agents.none])
    return plain($.ui.resolve(e), list.map(a => joined(`${L.status[a.status] ?? a.status}: ${title(a)}`, who(a))))
  })
}
