// SPDX-License-Identifier: Apache-2.0
// What is known of a subagent without drawing it: its price, its role, what its brief asked for, its place in the tree.
import type { AgentRun } from '../types'
import type { Tier } from './figure'

// List prices in USD per million tokens, and the context window, of the models a subagent can run on.
// A model missing here shows no cost, and its cost tier falls back to its name. The same prices appear in
// skills/route-work/SKILL.md: when they move, update both.
type Price = { in: number; out: number; cacheRead: number; context: number }
const prices = new Map<string, Price>([
  ['claude-haiku-4-5', { in: 1, out: 5, cacheRead: 0.1, context: 200_000 }],
  ['claude-haiku-5-5', { in: 0.1, out: 0.5, cacheRead: 0.01, context: 1_000_000 }],
  ['claude-sonnet-5', { in: 2, out: 10, cacheRead: 0.2, context: 1_000_000 }],
  ['claude-sonnet-5-5', { in: 2, out: 10, cacheRead: 0.1, context: 1_000_000 }],
  ['claude-sonnet-5-6', { in: 2, out: 10, cacheRead: 0.1, context: 1_000_000 }],
  ['claude-opus-4-8', { in: 5, out: 25, cacheRead: 0.5, context: 1_000_000 }],
  ['claude-opus-5', { in: 5, out: 25, cacheRead: 0.5, context: 1_000_000 }],
  ['claude-opus-5-5', { in: 4, out: 20, cacheRead: 0.2, context: 1_000_000 }],
  ['claude-opus-5-6', { in: 4, out: 20, cacheRead: 0.2, context: 1_000_000 }],
  ['claude-fable-5', { in: 10, out: 50, cacheRead: 1, context: 1_000_000 }],
  ['claude-fable-5-1', { in: 10, out: 50, cacheRead: 0.25, context: 1_000_000 }],
  ['claude-fable-5-2', { in: 8, out: 40, cacheRead: 0.2, context: 1_000_000 }],
])
const CACHE_WRITE_MULTIPLIER = 1.25

export const priceOf = (model?: string): Price | undefined =>
  model ? prices.get(model.replace(/\[1m\]$/, '').replace(/-\d{8}$/, '')) : undefined

export type Usage = { input_tokens?: number; output_tokens?: number; cache_read_input_tokens?: number; cache_creation_input_tokens?: number }
export const costOf = (model: string | undefined, u: Usage): number => {
  const p = priceOf(model)
  if (!p) return 0
  return (
    ((u.input_tokens || 0) * p.in +
      (u.cache_creation_input_tokens || 0) * p.in * CACHE_WRITE_MULTIPLIER +
      (u.cache_read_input_tokens || 0) * p.cacheRead +
      (u.output_tokens || 0) * p.out) /
    1e6
  )
}
// ── The role, which picks the figure ────────────────────────────────────────

// Exact names first, then a word in the name, so a new agent finds its family unedited.
const EXACT: Record<string, string> = {
  'security-reviewer': 'reviewer',
  scaffolder: 'builder',
  explore: 'reader',
  'web-fetch': 'reader',
  'claude-code-guide': 'reader',
  plan: 'lead',
  'migration-rehearser': 'runner',
}
const WORDS: [RegExp, string][] = [
  [/strateg/, 'strategist'],
  [/review|guard|critic/, 'reviewer'],
  [/implement|build|scaffold|port/, 'builder'],
  [/scout|fact|explore|fetch|guide|research|read/, 'reader'],
  [/blind|skill-run|run$|rehears|test/, 'runner'],
  [/lead|plan/, 'lead'],
  [/miner|audit/, 'miner'],
  [/author|writer|sync/, 'author'],
]

// A generic agent with children of its own is a lead by what it does; a named family keeps its figure.
export const asLeads = (list: AgentRun[]): AgentRun[] => {
  const parents = new Set(list.map(a => a.parentAgentId).filter(Boolean))
  return list.map(a => (a.family === 'generic' && a.agentId && parents.has(a.agentId) ? { ...a, family: 'lead' } : a))
}

export function familyOf(type: string): string {
  const bare = (type.split(':').pop() ?? type).toLowerCase()
  if (EXACT[bare]) return EXACT[bare]
  for (const [re, fam] of WORDS) if (re.test(bare)) return fam
  return 'generic'
}

// ── Cost tier: 1 haiku-class … 4 fable-class; 0 when the model is unknown ────

// From the output price in the table above, so a new model lands in its tier unedited; the name is the fallback.
export function tierOf(model?: string): Tier {
  const out = priceOf(model)?.out
  if (out !== undefined) return out <= 5 ? 1 : out <= 12 ? 2 : out <= 25 ? 3 : 4
  const m = (model ?? '').toLowerCase()
  return /haiku/.test(m) ? 1 : /sonnet/.test(m) ? 2 : /opus/.test(m) ? 3 : /fable|mythos/.test(m) ? 4 : 0
}

// ── What the brief asked for ────────────────────────────────────────────────

// The line route-work asks every Agent prompt to open with: `[route-work] shape=<shape> model=<model> effort=<effort>`.
export const ROUTING = /\[(?:route-work|model-routing)\]\s+shape=(\S+)(?:\s+model=(\S+))?(?:\s+effort=(\S+))?/
// The model line a name belongs to; the header may say `haiku` and the run report `claude-haiku-5-5`.
const LINES = ['haiku', 'sonnet', 'opus', 'fable', 'mythos']
const lineOf = (model?: string) => LINES.find(l => (model ?? '').toLowerCase().includes(l))

// The model the prompt asked for, when the run went to another line: a delegation routed to Haiku that
// ran on the session's Opus. Undefined while either side is unknown.
export function mismatchOf(a: AgentRun): string | undefined {
  const asked = lineOf(a.askedModel)
  const ran = lineOf(a.model)
  return asked && ran && asked !== ran ? asked : undefined
}
export const modelName = (m?: string) => (m ? m.replace(/^claude-/, '').replace(/-\d{8}$/, '').replace(/-(\d+)-(\d+)$/, ' $1.$2') : '')

// ── The tree: each agent under the one that spawned it ──────────────────────

export type Node = { a: AgentRun; depth: number }

// Roots are agents main spawned, or whose parent is no longer in the list.
const childrenOf = (list: AgentRun[]) => {
  const ids = new Set(list.map(a => a.agentId).filter(Boolean))
  const kids = new Map<string, AgentRun[]>()
  const roots: AgentRun[] = []
  for (const a of list) {
    const p = a.parentAgentId
    if (p && ids.has(p) && p !== a.agentId) kids.set(p, [...(kids.get(p) ?? []), a])
    else roots.push(a)
  }
  return { roots, kids }
}

const flatten = (root: AgentRun, kids: Map<string, AgentRun[]>): Node[] => {
  const out: Node[] = []
  const seen = new Set<string>()
  const walk = (a: AgentRun, depth: number) => {
    if (seen.has(a.id)) return
    seen.add(a.id)
    out.push({ a, depth })
    const cs = (a.agentId && kids.get(a.agentId)) || []
    cs.forEach(c => walk(c, depth + 1))
  }
  walk(root, 0)
  return out
}

/** Every tree, the newest first, children in spawn order. */
export function treesOf(list: AgentRun[]): Node[][] {
  const { roots, kids } = childrenOf(list)
  return roots.map(r => flatten(r, kids)).reverse()
}

