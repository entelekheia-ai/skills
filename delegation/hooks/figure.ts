// SPDX-License-Identifier: Apache-2.0
// The figures: a small bot whose body and tool say an agent's role, and whose finish says its cost tier.
// The only raw colours of the panes are here.
const INK = '#1F1E1D'
export type Tier = 0 | 1 | 2 | 3 | 4
const GOLD = '#E8B730'

/** The body's colour, one per role. */
const BODIES: Record<string, string> = {
  reviewer: '#6E8BD8',
  builder: '#E0913B',
  reader: '#4FA88A',
  runner: '#B07BD6',
  lead: '#D95C5C',
  miner: '#9C8559',
  author: '#3E9FC9',
  strategist: '#C9A53E',
  generic: '#9A9A96',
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

const made = new Map<string, string>()

/**
 * The picture of one role, tier and state. It is made once and holds no clock or count, so a redraw hands the
 * surface the same source and its animation goes on.
 */
export function figure(role: string, tier: Tier, isRunning: boolean): string {
  const id = `${role}/${tier}/${isRunning}`
  const known = made.get(id)
  if (known) return known
  const groups = new Map<string, string[]>([['bd', []]])
  const f: Fill = (cx, cy, w, h, c, cls = 'bd') => {
    if (!groups.has(cls)) groups.set(cls, [])
    groups.get(cls)?.push(`<rect x="${cx}" y="${cy}" width="${w}" height="${h}" fill="${c}"/>`)
  }
  bot(f, BODIES[role] ?? BODIES.generic ?? '#9A9A96', tier)
  ;(PROPS[role] ?? PROPS.generic)?.(f)
  const group = (cls: string) => `<g class="${cls}">${(groups.get(cls) ?? []).join('')}</g>`
  const inner = [...groups.keys()].filter(k => k !== 'bd' && k !== 'la' && k !== 'lb')
  const body = `<g class="bd">${(groups.get('bd') ?? []).join('')}${inner.map(group).join('')}</g>`
  const source = `<svg xmlns="http://www.w3.org/2000/svg" width="36" height="30" viewBox="0 0 24 20">${FIG_CSS}<g shape-rendering="crispEdges" opacity="${isRunning ? 1 : 0.55}"><g class="fg f-${role} t${tier}${isRunning ? ' run' : ''}">${body}${group('la')}${group('lb')}</g></g></svg>`
  made.set(id, source)
  return source
}
