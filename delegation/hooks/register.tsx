// SPDX-License-Identifier: Apache-2.0
import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { AgentRun } from '../types'

const PANE = 'delegation-agents'
// Every word the pane shows, by the `language` option of the plugin's userConfig.
const STRINGS = {
  en: {
    title: 'Agents',
    command: "Open the pane of this session's subagents: who spawned whom, on which model, at what cost",
    running: 'running',
    finished: 'finished',
    empty: 'No subagents in this session yet.',
    agents: 'agent(s)',
    steps: 'steps',
    level: 'level',
    cost: 'cost',
    asked: 'asked',
    mismatches: 'model mismatch(es)',
    runsOn: 'runs on',
    show: 'Agents',
    hide: 'Hide',
    families: {
      reviewer: 'reviewer', builder: 'builder', reader: 'reader', runner: 'runner', lead: 'lead',
      miner: 'miner', author: 'author', strategist: 'strategist', generic: 'generic',
    } as Record<string, string>,
  },
  'pt-BR': {
    title: 'Agentes',
    command: 'Abre o painel dos subagentes da sessão: quem lançou quem, em qual modelo e a que custo',
    running: 'rodando',
    finished: 'terminados',
    empty: 'Nenhum subagente nesta sessão ainda.',
    agents: 'agente(s)',
    steps: 'passos',
    level: 'nível',
    cost: 'custo',
    asked: 'pediu',
    mismatches: 'divergência(s) de modelo',
    runsOn: 'rodando no',
    show: 'Agentes',
    hide: 'Ocultar',
    families: {
      reviewer: 'revisor', builder: 'construtor', reader: 'leitor', runner: 'executor', lead: 'líder',
      miner: 'minerador', author: 'autor', strategist: 'estrategista', generic: 'genérico',
    } as Record<string, string>,
  },
}
let L = STRINGS.en
const FONT = "-apple-system,BlinkMacSystemFont,'SF Pro Text','Segoe UI',sans-serif"
const INK = '#1F1E1D'
const ROW_H = 58

const agents = atom({ plugin: 'delegation', key: 'agents' } as const, [] as AgentRun[], { shape: 'agents-1' })
const now = atom({ plugin: 'delegation', key: 'now' } as const, 0, { shape: 'now-1' })
const isDoneOpen = atom({ plugin: 'delegation', key: 'isDoneOpen' } as const, true, { shape: 'done-1' })
// Agents whose mismatch band the person hid; a new mismatch shows the band again.
const hidden = atom({ plugin: 'delegation', key: 'hidden' } as const, [] as string[], { shape: 'hidden-1' })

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
  ['claude-fable-5', { in: 10, out: 50, cacheRead: 0.25, context: 1_000_000 }],
  ['claude-fable-5-1', { in: 10, out: 50, cacheRead: 0.25, context: 1_000_000 }],
  ['claude-fable-5-2', { in: 8, out: 40, cacheRead: 0.2, context: 1_000_000 }],
])
const CACHE_WRITE_MULTIPLIER = 1.25

const priceOf = (model?: string): Price | undefined =>
  model ? prices.get(model.replace(/\[1m\]$/, '').replace(/-\d{8}$/, '')) : undefined

type Usage = { input_tokens?: number; output_tokens?: number; cache_read_input_tokens?: number; cache_creation_input_tokens?: number }
const costOf = (model: string | undefined, u: Usage): number => {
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
let isAutoOpened = false

// ── Families ────────────────────────────────────────────────────────────────

type Family = { color: string }
const FAMILIES: Record<string, Family> = {
  reviewer: { color: '#6E8BD8' },
  builder: { color: '#E0913B' },
  reader: { color: '#4FA88A' },
  runner: { color: '#B07BD6' },
  lead: { color: '#D95C5C' },
  miner: { color: '#9C8559' },
  author: { color: '#3E9FC9' },
  strategist: { color: '#C9A53E' },
  generic: { color: '#9A9A96' },
}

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

const familyInfo = (fam: string): Family & { word: string } => ({
  color: (FAMILIES[fam] ?? FAMILIES.generic)?.color ?? '#9A9A96',
  word: L.families[fam] ?? L.families.generic ?? fam,
})

// ── Cost tier: 1 haiku-class … 4 fable-class; 0 when the model is unknown ────

type Tier = 0 | 1 | 2 | 3 | 4
const GOLD = '#E8B730'

// From the output price in the table above, so a new model lands in its tier unedited; the name is the fallback.
export function tierOf(model?: string): Tier {
  const out = priceOf(model)?.out
  if (out !== undefined) return out <= 5 ? 1 : out <= 12 ? 2 : out <= 25 ? 3 : 4
  const m = (model ?? '').toLowerCase()
  return /haiku/.test(m) ? 1 : /sonnet/.test(m) ? 2 : /opus/.test(m) ? 3 : /fable|mythos/.test(m) ? 4 : 0
}

const BADGE: Record<Tier, { text: string; color: string }> = {
  0: { text: '', color: '' },
  1: { text: '$', color: '#3B9C5F' },
  2: { text: '$$', color: '#8A8A86' },
  3: { text: '$$$', color: '#D98A2B' },
  4: { text: '$$$$ ✨', color: '#C9A53E' },
}

// ── The figure: a round little bot, 12×9 body, two feet, an antenna, a prop ──

type Fill = (x: number, y: number, w: number, h: number, c: string, cls?: string) => void

const stamp = (f: Fill, x: number, y: number, rows: string[], map: Record<string, string>, cls?: string): void =>
  rows.forEach((row, dy) => [...row].forEach((ch, dx) => map[ch] && f(x + dx, y + dy, 1, 1, map[ch] ?? '', cls)))

const BODY = ['..bbbbbbbb..', '.bbbbbbbbbb.', 'bbbbbbbbbbbb', 'bbbbbbbbbbbb', 'bbbbbbbbbbbb', 'bbbbbbbbbbbb', 'bbbbbbbbbbbb', '.bbbbbbbbbb.', '..bbbbbbbb..']

// The body's 1-pixel ring, for the gold outline.
const RING: [number, number][] = (() => {
  const on = (x: number, y: number) => BODY[y]?.[x] === 'b'
  const out: [number, number][] = []
  for (let y = -1; y <= BODY.length; y++)
    for (let x = -1; x <= 12; x++)
      if (!on(x, y) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx = 0, dy = 0]) => on(x + dx, y + dy))) out.push([x, y])
  return out
})()

const bot = (f: Fill, color: string, tier: Tier): void => {
  if (tier === 4) RING.forEach(([x, y]) => f(4 + x, 8 + y, 1, 1, GOLD))
  stamp(f, 4, 8, BODY, { b: color })
  // Finish: none on haiku (matte), the usual sheen, a brighter one plus a glint on opus.
  if (tier !== 1) f(6, 9, 8, 1, tier >= 3 ? 'rgba(255,255,255,.45)' : 'rgba(255,255,255,.28)')
  if (tier === 3) [[13, 10], [12, 11], [13, 11], [11, 12], [12, 12], [10, 13], [11, 13]].forEach(([x = 0, y = 0]) => f(x, y, 1, 1, 'rgba(255,255,255,.8)', 'glint'))
  f(6, 11, 2, 2, INK, 'eye')
  f(12, 11, 2, 2, INK, 'eye')
  f(9, 14, 2, 1, 'rgba(0,0,0,.25)')
  f(9, 6, 2, 2, '#5A5A58')
  // Antenna: grey dot (haiku), the family's dot (sonnet), two dots (opus), a gold star (fable).
  if (tier === 4) stamp(f, 8, 2, ['.y.', 'yyy', '.y.'], { y: GOLD }, 'star')
  else {
    f(9, 4, 2, 2, tier === 1 ? '#A8A8A4' : color, 'tip')
    if (tier === 3) f(9, 1, 2, 2, color, 'tip2')
  }
  f(6, 17, 2, 2, INK, 'la')
  f(12, 17, 2, 2, INK, 'lb')
  // Fable's sparkles around the head, twinkling while it runs.
  if (tier === 4) {
    stamp(f, 0, 2, ['.s.', 'sws', '.s.'], { s: GOLD, w: '#FFF6D5' }, 'spk1')
    stamp(f, 13, 0, ['.s.', 'sws', '.s.'], { s: GOLD, w: '#FFF6D5' }, 'spk2')
    f(2, 7, 1, 1, GOLD, 'spk3')
  }
}

const PROPS: Record<string, (f: Fill) => void> = {
  reviewer: f => {
    stamp(f, 16, 4, ['.kkk.', 'k...k', 'k...k', 'k...k', '.kkk.'], { k: '#3A3A3C' }, 'it')
    f(17, 5, 3, 3, 'rgba(169,214,245,.75)', 'it')
    f(17, 5, 1, 1, '#fff', 'gl')
    f(16, 9, 1, 3, '#7A4A26', 'it')
  },
  builder: f => {
    f(16, 6, 6, 2, '#6B6B6B', 'it')
    f(18, 8, 2, 6, '#8B5A2B', 'it')
  },
  reader: f => {
    f(16, 7, 6, 8, '#C9A66B', 'it')
    f(17, 8, 4, 6, '#FBFAF7', 'it')
    f(18, 6, 2, 2, '#8E929A', 'it')
    f(17, 9, 3, 1, '#B8B6B0', 'ln1')
    f(17, 11, 4, 1, '#B8B6B0', 'ln2')
  },
  runner: f => {
    f(4, 11, 12, 2, '#2B2B2B')
    f(16, 11, 2, 1, '#2B2B2B', 'it')
    f(17, 12, 1, 3, '#2B2B2B', 'it')
  },
  lead: f => {
    f(17, 2, 1, 13, '#8E929A')
    stamp(f, 18, 2, ['rrrr', 'rrrr', 'rrr.', 'rr..'], { r: '#D95C5C' }, 'flag')
  },
  miner: f => {
    stamp(f, 15, 4, ['.gggg.', 'g....g', '..kk..', '..kk..', '..kk..', '..kk..'], { g: '#8E929A', k: '#8B5A2B' }, 'it')
  },
  author: f => {
    f(16, 8, 6, 8, '#FBFAF7', 'pp')
    f(16, 8, 6, 1, '#E4E2DC', 'pp')
    f(17, 10, 4, 1, '#B8B6B0', 'ln1')
    f(17, 12, 3, 1, '#B8B6B0', 'ln2')
    stamp(f, 18, 4, ['....y', '...r.', '..r..', '.r...', 'k....'], { r: '#D95C5C', y: '#F5C542', k: INK }, 'it')
  },
  strategist: f => {
    stamp(f, 3, 13, ['pppppppppppppp', 'pgggppbbbbppxp', 'pggppbbbbppppp', 'pppppppppppppp'], { p: '#EFE4C4', g: '#8DBF7A', b: '#8EC3E6', x: '#D0453F' }, 'it')
    f(7, 13, 1, 4, '#D8C9A0', 'it')
    f(12, 13, 1, 4, '#D8C9A0', 'it')
    f(2, 13, 2, 2, '#C9A53E', 'it')
    f(16, 13, 2, 2, '#C9A53E', 'it')
  },
  generic: () => {},
}

// Pure CSS, run by the compositor: no redraw animates anything.
const FIG_CSS = `<style>
.fg g{transform-box:fill-box}
.run .bd{animation:bob .6s steps(1) infinite}
.run .la{animation:st .6s steps(1) infinite}.run .lb{animation:st .6s steps(1) infinite -.3s}
.run .tip{animation:blink 1.2s steps(1) infinite}
.eye{animation:wink 4s steps(1) infinite}
@keyframes bob{50%{transform:translateY(1px)}}@keyframes st{50%{transform:translateY(-1px)}}
@keyframes blink{50%{opacity:.2}}@keyframes wink{96%{transform:scaleY(.2)}}
.f-reviewer.run .it{animation:scan 1.2s ease-in-out infinite}.f-reviewer.run .gl{animation:blink .6s steps(1) infinite}
@keyframes scan{50%{transform:translate(-2px,2px)}}
.f-builder.run .it{transform-origin:50% 100%;animation:hammer .6s ease-in-out infinite}
@keyframes hammer{50%{transform:rotate(-40deg)}}
.f-reader.run .ln1{animation:blink .6s steps(1) infinite}.f-reader.run .ln2{animation:blink .6s steps(1) infinite -.3s}
.f-runner.run .it{transform-origin:0 0;animation:knot .4s ease-in-out infinite}
@keyframes knot{50%{transform:rotate(20deg)}}
.f-lead.run .flag{transform-origin:0 50%;animation:wave .4s steps(1) infinite}
@keyframes wave{50%{transform:skewY(-12deg) scaleX(.85)}}
.f-miner.run .it{transform-origin:50% 100%;animation:dig .5s ease-in-out infinite}
@keyframes dig{50%{transform:rotate(35deg)}}
.f-author.run .it{transform-origin:0 100%;animation:write .5s ease-in-out infinite}.f-author.run .ln1{animation:blink .6s steps(1) infinite}.f-author.run .ln2{animation:blink .6s steps(1) infinite -.3s}
@keyframes write{50%{transform:translate(-1px,1px) rotate(-10deg)}}
.f-strategist.run .it{animation:study 1.6s ease-in-out infinite}
@keyframes study{50%{transform:translateY(-1px)}}
.t1{filter:saturate(.45) brightness(1.06)}
.glint,.spk1,.spk2,.spk3{opacity:0}
.run .glint{animation:glint 2.4s steps(1) infinite}@keyframes glint{0%,80%{opacity:0}84%,92%{opacity:1}}
.run .tip2{animation:blink 1.2s steps(1) infinite -.6s}
.run .star{animation:pulse 1.2s ease-in-out infinite}@keyframes pulse{50%{opacity:.45}}
.run .spk1{animation:tw 1.4s steps(1) infinite}.run .spk2{animation:tw 1.4s steps(1) infinite -.5s}.run .spk3{animation:tw 1.4s steps(1) infinite -.9s}
@keyframes tw{0%,40%{opacity:1}41%,100%{opacity:0}}
@media (prefers-reduced-motion: reduce){.fg *{animation:none!important}.run .spk1,.run .spk2{opacity:1}}
</style>`

const PANE_CSS = `<style>
.t{fill:#1f1f1f}.s{fill:#6b6b68}.k{fill:#ecebe8}.ln{stroke:#e4e4e1}
@media (prefers-color-scheme: dark){.t{fill:#ececec}.s{fill:#a8a8a4}.k{fill:#2c2c2b}.ln{stroke:#333331}}
.live{animation:p 1.6s ease-in-out infinite}@keyframes p{50%{opacity:.3}}
@media (prefers-reduced-motion: reduce){.live{animation:none}}
</style>`

const figure = (x: number, y: number, fam: string, isRunning: boolean, tier: Tier = 0, scale = 1.6): string => {
  const groups = new Map<string, string[]>([['bd', []]])
  const f: Fill = (cx, cy, w, h, c, cls = 'bd') => {
    if (!groups.has(cls)) groups.set(cls, [])
    groups.get(cls)?.push(`<rect x="${cx}" y="${cy}" width="${w}" height="${h}" fill="${c}"/>`)
  }
  bot(f, familyInfo(fam).color, tier)
  ;(PROPS[fam] ?? PROPS.generic)?.(f)
  const group = (cls: string) => `<g class="${cls}">${(groups.get(cls) ?? []).join('')}</g>`
  const inner = [...groups.keys()].filter(k => k !== 'bd' && k !== 'la' && k !== 'lb')
  const body = `<g class="bd">${(groups.get('bd') ?? []).join('')}${inner.map(group).join('')}</g>`
  return `<g transform="translate(${x},${y}) scale(${scale})" shape-rendering="crispEdges" opacity="${isRunning ? 1 : 0.55}"><g class="fg f-${fam} t${tier}${isRunning ? ' run' : ''}">${body}${group('la')}${group('lb')}</g></g>`
}

// ── Formatting ──────────────────────────────────────────────────────────────

const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const textWidth = (s: string, size: number) => s.length * size * 0.56
const fit = (s: string, size: number, w: number) => {
  const max = Math.max(4, Math.floor(w / (size * 0.56)))
  return s.length > max ? s.slice(0, max - 1) + '…' : s
}
const fmtTokens = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : `${n}`)
const fmtTime = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000))
  return s >= 60 ? `${Math.floor(s / 60)}m${String(s % 60).padStart(2, '0')}s` : `${s}s`
}
const modelName = (m?: string) => (m ? m.replace(/^claude-/, '').replace(/-(\d+)-(\d+)$/, ' $1.$2') : '—')
const elapsed = (a: AgentRun, at: number) => (a.endedAt ?? at) - a.startedAt

// The line route-work asks every Agent prompt to open with: `[route-work] shape=<shape> model=<model> effort=<effort>`.
const ROUTING = /\[(?:route-work|model-routing)\]\s+shape=(\S+)(?:\s+model=(\S+))?(?:\s+effort=(\S+))?/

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
const WARN = '#D9772B'

const metaOf = (a: AgentRun) =>
  [modelName(a.model), a.effort ? `effort ${a.effort}` : '', a.shape ? `shape ${a.shape}` : ''].filter(Boolean).join(' · ')
const fmtCost = (n: number) => (n >= 1 ? `$${n.toFixed(2)}` : `$${n.toFixed(3)}`)
const ctxPct = (a: AgentRun) => {
  const w = priceOf(a.model)?.context
  return w ? ` ${Math.min(100, Math.round((a.contextTokens / w) * 100))}%` : ''
}
const statsOf = (a: AgentRun, at: number) =>
  [
    `ctx${ctxPct(a)} ${fmtTokens(a.contextTokens)}`,
    `${fmtTokens(a.tokens)} tokens`,
    priceOf(a.model) ? `≈${fmtCost(a.costUsd || 0)}` : '',
    `${a.steps} ${L.steps}`,
    fmtTime(elapsed(a, at)),
  ]
    .filter(Boolean)
    .join(' · ')

const statusMark = (x: number, y: number, a: AgentRun, color: string): string => {
  if (a.status === 'running') return `<circle class="live" cx="${x}" cy="${y}" r="3.5" fill="${color}"/>`
  if (a.status === 'done')
    return `<path d="M${x - 5} ${y}l3.5 3.5 6.5-7" fill="none" stroke="#3B9C5F" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`
  return `<path d="M${x - 4} ${y - 4}l8 8M${x + 4} ${y - 4}l-8 8" stroke="#D0453F" stroke-width="1.8" stroke-linecap="round"/>`
}

// ── The tree: each agent under the one that spawned it ──────────────────────

const INDENT = 20
const MAX_DEPTH = 4

type Node = { a: AgentRun; depth: number; isLast: boolean; open: boolean[] }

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
  const walk = (a: AgentRun, depth: number, isLast: boolean, open: boolean[]) => {
    if (seen.has(a.id)) return
    seen.add(a.id)
    out.push({ a, depth, isLast, open })
    const cs = (a.agentId && kids.get(a.agentId)) || []
    cs.forEach((c, i) => walk(c, depth + 1, i === cs.length - 1, depth === 0 ? [] : [...open, !isLast]))
  }
  walk(root, 0, true, [])
  return out
}

const isTreeRunning = (n: Node[]) => n.some(x => x.a.status === 'running')

// Elbow lines: one per ancestor still having siblings below, plus this row's own.
const connectorSvg = (n: Node): string => {
  if (n.depth === 0) return ''
  const d = Math.min(n.depth, MAX_DEPTH)
  const parts: string[] = []
  n.open.slice(0, d - 1).forEach((isOpen, i) => {
    if (isOpen) parts.push(`M${(i + 1) * INDENT - 8} 0V${ROW_H}`)
  })
  const x = d * INDENT - 8
  parts.push(`M${x} 0V${n.isLast ? ROW_H / 2 - 4 : ROW_H}`)
  parts.push(`M${x} ${ROW_H / 2 - 4}H${x + 10}`)
  return `<path d="${parts.join('')}" fill="none" class="tree" stroke-width="1.2" stroke-linecap="round"/>`
}

const rowSvg = (W: number, a: AgentRun, at: number, n?: Node): string => {
  const fam = familyInfo(a.family)
  const dx = n ? Math.min(n.depth, MAX_DEPTH) * INDENT : 0
  const textX = 46 + dx
  const textW = W - textX - 22
  const kind = a.type.split(':').pop() ?? a.type
  const badge = BADGE[tierOf(a.model)]
  const asked = mismatchOf(a)
  const warn = asked ? `⚠ ${L.asked} ${asked}` : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${ROW_H}" viewBox="0 0 ${W} ${ROW_H}">${PANE_CSS}${FIG_CSS}<style>.tree{stroke:#b5b4b0}@media (prefers-color-scheme: dark){.tree{stroke:#55554f}}</style>
${n ? connectorSvg(n) : ''}
${figure(4 + dx, 10, a.family, a.status === 'running', tierOf(a.model))}
<text class="t" x="${textX}" y="17" font-family="${FONT}" font-size="13" font-weight="600">${xml(fit(a.description || kind, 13, textW))}</text>
<text x="${textX}" y="33" font-family="${FONT}" font-size="11"><tspan fill="${fam.color}">${xml(fam.word)}</tspan>${badge.text ? `<tspan fill="${badge.color}" font-weight="700">  ${xml(badge.text)}</tspan>` : ''}<tspan class="s">  ${xml(fit(`${kind} · ${metaOf(a)}`, 11, textW - textWidth(fam.word, 11) - (badge.text ? textWidth(badge.text, 11) + 10 : 0) - 8))}</tspan></text>
<text class="s" x="${textX}" y="48" font-family="${FONT}" font-size="11" font-variant-numeric="tabular-nums">${warn ? `<tspan fill="${WARN}" font-weight="700">${xml(warn)}</tspan>  ` : ''}${xml(fit(statsOf(a, at), 11, textW - (warn ? textWidth(warn, 11) + 10 : 0)))}</text>
${statusMark(W - 10, 15, a, fam.color)}
<line class="ln" x1="${dx}" y1="${ROW_H - 0.5}" x2="${W}" y2="${ROW_H - 0.5}"/>
</svg>`
}

// ── Hooks ───────────────────────────────────────────────────────────────────

async function openPane($: EngineInterface, focus = false) {
  await update($, now, () => Date.now())
  await $.ui.open({ id: PANE, title: L.title, closeOnEscape: true, ...(focus ? { focus: true } : {}) })
}

export const register: Register = (on, options) => {
  L = options.language === 'pt-BR' ? STRINGS['pt-BR'] : STRINGS.en
  on('session.start', async ($, e, next) => {
    const started = await next(e)
    await $.command.register({ name: 'agent-tree', description: L.command })
    // Ticks the running agents' clocks; quiet when nothing runs.
    $.clock.every(1000, () => {
      void (async () => {
        const list = await read($, agents)
        if (!list.some(a => a.status === 'running')) return
        const at = await $.clock.now()
        await update($, now, () => at)
      })()
    })
    return started
  })

  on('command.run', { command: 'agent-tree' }, async $ => {
    await openPane($, true)
    return {}
  })

  on('agent.spawn', async ($, e, next) => {
    const started = await next(e)
    if (started.deny !== undefined) return started
    // Drawing is a side effect: a failure here must never refuse or change the spawn.
    const track = async () => {
      const at = await $.clock.now()
      const routing = e.prompt.match(ROUTING)
      const run: AgentRun = {
        id: started.agentId ?? e.tool_use_id,
        agentId: started.agentId,
        parentAgentId: e.parentAgentId,
        type: e.subagentType || 'general-purpose',
        family: familyOf(e.subagentType || 'general-purpose'),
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
      if (!isAutoOpened) {
        isAutoOpened = true
        void openPane($)
      }
    }
    await track().catch(() => undefined)
    return started
  })

  // Each model request of a subagent: live context and tokens.
  on('turn.step', async function* ($, e, next) {
    const result = yield* next(e)
    const agentId = e.agentId
    const usage = result.usage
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
      await update($, agents, list =>
        list.map((a): AgentRun => (a.agentId !== agentId ? a : { ...a, status: e.reason === 'answer' ? 'done' : 'failed', endedAt: at })),
      )
      await update($, now, () => at)
    }
    return next(e)
  })


  // A band above the prompt, only while a running agent is on another model line than it was asked for:
  // the moment to stop it, before the cost lands. Nothing is drawn otherwise.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const hide = await read($, hidden)
    const off = (await read($, agents)).filter(a => a.status === 'running' && mismatchOf(a) && !hide.includes(a.id))
    const first = off[0]
    if (e.props.hasSurvey || !first) return next(e)
    const { Box, Button, Text } = $.ui.resolve(e)
    const more = off.length > 1 ? ` (+${off.length - 1})` : ''
    return (
      <Box flexDirection="row" columnGap={1}>
        <Text color={WARN} bold>
          ⚠
        </Text>
        <Text wrap="truncate-end">
          {first.description || first.type}: {L.asked} {mismatchOf(first)}, {L.runsOn} {modelName(first.model)}
          {more}
        </Text>
        <Button key="show" label={L.show} onPress={() => void openPane($, true)} />
        <Button key="hide" label={L.hide} onPress={() => void update($, hidden, h => [...h, ...off.map(a => a.id)].slice(-200))} />
      </Box>
    )
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const ui = $.ui.resolve(e)
    const { Box, Text, Button } = ui
    // A generic agent that spawned others is leading them: draw it as a lead, whatever its name.
    const list = asLeads(await read($, agents))
    const doneOpen = await read($, isDoneOpen)
    const at = Math.max(await read($, now), ...list.map(a => a.startedAt), 0)
    // A tree stays in the running section while any agent in it runs; newest tree first, children in spawn order.
    const { roots, kids } = childrenOf(list)
    const trees = roots.map(r => flatten(r, kids)).reverse()
    const running = trees.filter(isTreeRunning).flat()
    const finished = trees.filter(t => !isTreeRunning(t)).flat()
    const runningCount = list.filter(a => a.status === 'running').length
    const finishedCount = list.length - runningCount

    const toggleDone = (
      <Button
        key="done"
        plain
        label={`${doneOpen ? '▾' : '▸'} ${L.finished} · ${finishedCount}`}
        onPress={() => void update($, isDoneOpen, v => !v)}
      />
    )
    const empty = list.length === 0 && <Text dimColor>{L.empty}</Text>
    const total = list.reduce((n, a) => n + (a.costUsd || 0), 0)
    const diverging = list.filter(a => mismatchOf(a)).length
    const totals = list.length > 0 && (
      <Text dimColor>
        {list.length} {L.agents} · {fmtTokens(list.reduce((n, a) => n + a.tokens, 0))} tokens{total > 0 ? ` · ≈${fmtCost(total)}` : ''}
        {diverging > 0 ? <Text color={WARN} bold>{` · ⚠ ${diverging} ${L.mismatches}`}</Text> : null}
      </Text>
    )

    if ((e.surface === 'desktop' || e.surface === 'vscode') && 'Svg' in ui) {
      const { Svg } = ui
      const W = Math.max(240, Math.min(900, (e.props.bodyColumns || 40) * 8 - 8))
      const svgRow = (n: Node) => {
        const a = n.a
        return (
          <Svg
            key={a.id}
            source={rowSvg(W, a, at, n)}
            alt={`${n.depth > 0 ? `${L.level} ${n.depth}, ` : ''}${a.description}: ${familyInfo(a.family).word}, ${modelName(a.model)}${BADGE[tierOf(a.model)].text ? ` (${L.cost} ${BADGE[tierOf(a.model)].text.split(' ')[0]})` : ''}${mismatchOf(a) ? `, ⚠ ${L.asked} ${mismatchOf(a)}` : ''}, ${a.status}`}
            width={W}
            height={ROW_H}
          />
        )
      }
      return (
        <Box flexDirection="column">
          {empty}
          {totals}
          {runningCount > 0 && <Text dimColor>{L.running} · {runningCount}</Text>}
          {running.map(svgRow)}
          {finished.length > 0 && toggleDone}
          {doneOpen && finished.map(svgRow)}
        </Box>
      )
    }

    // Terminal (and any surface without Svg): the same rows in text.
    const glyph = (a: AgentRun) => (a.status === 'running' ? '●' : a.status === 'done' ? '✓' : '✕')
    // Tree prefix in box-drawing characters: "│  " for an ancestor with siblings below, "├─ "/"└─ " for the row.
    const branch = (n: Node, isHead: boolean) => {
      if (n.depth === 0) return isHead ? '' : '  '
      const d = Math.min(n.depth, MAX_DEPTH)
      const up = n.open.slice(0, d - 1).map(o => (o ? '│  ' : '   ')).join('')
      return up + (isHead ? (n.isLast ? '└─ ' : '├─ ') : n.isLast ? '   ' : '│  ') + (isHead ? '' : '  ')
    }
    const textRow = (n: Node) => {
      const a = n.a
      const fam = familyInfo(a.family)
      return (
        <Box key={a.id} flexDirection="column" marginBottom={1}>
          <Box flexDirection="row" columnGap={1}>
            {n.depth > 0 && <Text dimColor>{branch(n, true).trimEnd()}</Text>}
            <Text color={fam.color}>▣</Text>
            <Text bold wrap="truncate-end">{a.description || a.type}</Text>
            <Text color={a.status === 'failed' ? 'red' : a.status === 'done' ? 'green' : fam.color}>{glyph(a)}</Text>
          </Box>
          <Text dimColor wrap="truncate-end">
            {branch(n, false)}<Text color={fam.color}>{fam.word}</Text>
            {BADGE[tierOf(a.model)].text ? (
              <Text color={BADGE[tierOf(a.model)].color} bold>
                {' '}
                {BADGE[tierOf(a.model)].text}
              </Text>
            ) : null}{' '}
            · {a.type.split(':').pop()} · {metaOf(a)}
          </Text>
          <Text dimColor wrap="truncate-end">
            {branch(n, false)}
            {mismatchOf(a) ? <Text color={WARN} bold>{`⚠ ${L.asked} ${mismatchOf(a)} · `}</Text> : null}
            {statsOf(a, at)}
          </Text>
        </Box>
      )
    }
    return (
      <Box flexDirection="column">
        {empty}
        {totals}
        {runningCount > 0 && <Text dimColor>{L.running} · {runningCount}</Text>}
        {running.map(textRow)}
        {finished.length > 0 && toggleDone}
        {doneOpen && finished.map(textRow)}
      </Box>
    )
  })
}
