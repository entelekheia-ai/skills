// SPDX-License-Identifier: Apache-2.0
// What the pane and the band share: what a status means, how outside text is cleaned, and the row, the section, the
// card and the level every one of them is made of.
import type { EngineInterface } from 'claude-code'

import type { Strings } from './strings'
import { figure, type Tier } from './figure'

export type Ui = ReturnType<EngineInterface['ui']['resolve']>
/** Where a tree is drawn. `isApp` is every surface but the terminal: proportional text, sizes and figures. */
export type Site = { ui: Ui; isApp: boolean; L: Strings }
export const siteOf = (ui: Ui, surface: string, L: Strings): Site => ({ ui, isApp: surface !== 'terminal', L })

// ── What a status means: every pane, band and surface asks `look` ───────────

export type Color = 'success' | 'suggestion' | 'warning' | 'error' | 'inactive'
export type Look = { glyph: string; color: Color }

const LOOKS: Record<string, Look> = {
  running: { glyph: '●', color: 'suggestion' },
  done: { glyph: '✓', color: 'success' },
  failed: { glyph: '✕', color: 'error' },
  stopped: { glyph: '■', color: 'warning' },
}
/** A status this version does not know is neutral, never a failure. */
export const look = (status: string): Look =>
  Object.hasOwn(LOOKS, status) ? (LOOKS[status] as Look) : { glyph: '·', color: 'inactive' }

// ── Text and figures ────────────────────────────────────────────────────────

/** One line, cut, without control, bidirectional or invisible characters: a brief is outside text. */
export function clean(value: unknown, max = 200): string {
  if (typeof value !== 'string') return ''
  const letters = [...value.replace(/[\p{C}\p{Zl}\p{Zp}\p{DI}⠀\s]+/gu, ' ').trim()]
  return letters.length > max ? `${letters.slice(0, max - 1).join('')}…` : letters.join('')
}
export const joined = (...parts: (string | undefined | false)[]) => parts.filter(Boolean).join(' · ')
export const fmtTokens = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : `${n}`)
export const fmtCost = (n: number) => (n >= 0.095 ? `$${n.toFixed(2)}` : `$${n.toFixed(3)}`)
export const fmtTime = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s >= 3600) return `${Math.floor(s / 3600)}h${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}m`
  return s >= 60 ? `${Math.floor(s / 60)}m${String(s % 60).padStart(2, '0')}s` : `${s}s`
}

// ── The pieces ──────────────────────────────────────────────────────────────

export type Figure = { role: string; tier: Tier; isRunning: boolean; alt: string }
type Row = {
  id: string
  status: string
  title: string
  /** The one figure at the right; it never gives way to the title. */
  right?: string
  /** The second line: a success has none. */
  sub?: string
  /** The second line's colour when it says what is wrong. */
  subColor?: Color
  subRight?: string
  picture?: Figure
  depth?: number
}

const picture = ({ ui }: Site, f: Figure) => {
  if (!('Svg' in ui)) return undefined
  const { Svg } = ui
  return <Svg source={figure(f.role, f.tier, f.isRunning)} alt={f.alt} width={36} height={30} />
}

const MAX_DEPTH = 4

export function row(site: Site, r: Row) {
  const { Box, Text } = site.ui
  const { glyph, color } = look(r.status)
  const depth = Math.min(r.depth ?? 0, MAX_DEPTH)
  const small = site.isApp ? ({ size: 'footnote' } as const) : {}
  const drawn = r.picture && site.isApp ? picture(site, r.picture) : undefined
  return (
    <Box key={r.id} flexDirection="row" alignItems={(r.sub || r.picture) && site.isApp ? 'center' : 'flex-start'} columnGap={1} marginLeft={depth * 2}>
      {depth > 0 && !site.isApp && <Text dimColor>└</Text>}
      <Box flexShrink={0}>{drawn ?? <Text color={color}>{glyph}</Text>}</Box>
      <Box flexDirection="column" flexGrow={1} flexShrink={1} minWidth={0}>
        <Box flexDirection="row" columnGap={1} justifyContent="space-between">
          <Box flexShrink={1} minWidth={0}>
            <Text wrap="truncate-end" maxLines={1}>{r.title}</Text>
          </Box>
          {r.right && (
            <Box flexShrink={0}>
              <Text dimColor tabular {...small}>{r.right}</Text>
            </Box>
          )}
        </Box>
        {r.sub && (
          <Box flexDirection="row" columnGap={1} justifyContent="space-between">
            <Box flexShrink={1} minWidth={0}>
              <Text {...(r.subColor ? { color: r.subColor } : { dimColor: true })} wrap="truncate-end" maxLines={1} {...small}>{r.sub}</Text>
            </Box>
            {r.subRight && (
              <Box flexShrink={0}>
                <Text dimColor tabular {...small}>{r.subRight}</Text>
              </Box>
            )}
          </Box>
        )}
      </Box>
    </Box>
  )
}

type Child = unknown
export function section({ ui, isApp }: Site, title: string, children: Child, color?: Color) {
  const { Box, Text } = ui
  return (
    <Box key={`section-${title}`} flexDirection="column" rowGap={isApp ? 0.5 : 0}>
      <Text weight="semibold" {...(color ? { color } : {})} {...(isApp ? { size: 'footnote' as const } : {})}>{title}</Text>
      {children as never}
    </Box>
  )
}

/** The one thing in evidence: a frame and the larger text. */
export function card(site: Site, c: { status: string; title: string; right?: string; sub?: string; picture?: Figure; children?: Child }) {
  const { Box, Text } = site.ui
  const { glyph, color } = look(c.status)
  const drawn = c.picture && site.isApp ? picture(site, c.picture) : undefined
  return (
    <Box flexDirection="column" rowGap={site.isApp ? 0.6 : 0} borderStyle="round" borderColor="promptBorder" paddingX={1} paddingY={site.isApp ? 0.7 : 0}>
      <Box flexDirection="row" columnGap={1} alignItems={site.isApp ? 'center' : 'flex-start'}>
        <Box flexShrink={0}>{drawn ?? <Text color={color}>{glyph}</Text>}</Box>
        <Box flexDirection="column" flexGrow={1} flexShrink={1} minWidth={0}>
          <Text weight="semibold" maxLines={2} {...(site.isApp ? { size: 'heading' as const } : {})}>{c.title}</Text>
          {c.sub && <Text dimColor wrap="truncate-end" maxLines={1} {...(site.isApp ? { size: 'footnote' as const } : {})}>{c.sub}</Text>}
        </Box>
        {c.right && (
          <Box flexShrink={0}>
            <Text weight="medium" tabular>{c.right}</Text>
          </Box>
        )}
      </Box>
      {c.children as never}
    </Box>
  )
}

/** A level that goes up and down, such as the context in use: a filled Box inside another. */
export function level({ ui, isApp }: Site, percent: number, words: string) {
  const { Box, Text } = ui
  const full = Math.max(0, Math.min(100, Math.round(percent)))
  return (
    <Box flexDirection="row" columnGap={1} alignItems="center">
      <Box flexGrow={1} flexShrink={1} minWidth={0} height={isApp ? 0.3 : 1} backgroundColor={isApp ? 'promptBorder' : 'userMessageBackground'}>
        {full > 0 && <Box width={`${Math.max(2, full)}%`} height={isApp ? 0.3 : 1} backgroundColor={full >= 80 ? 'warning' : 'suggestion'} />}
      </Box>
      <Box flexShrink={0}>
        <Text dimColor tabular {...(isApp ? { size: 'footnote' as const } : {})}>{words}</Text>
      </Box>
    </Box>
  )
}

export function toggle({ ui, L }: Site, key: string, what: string, isOpen: boolean, onPress: () => Promise<unknown>) {
  const { Box, Button } = ui
  return (
    <Box key={`toggle-${key}`} flexDirection="row">
      <Button key={key} label={`${isOpen ? L.hide : L.show} ${what}`} dimColor onPress={async () => void (await onPress())} />
    </Box>
  )
}

export function note({ ui, isApp }: Site, text: string) {
  const { Text } = ui
  return <Text dimColor tabular {...(isApp ? { size: 'footnote' as const } : {})}>{text}</Text>
}

/** The minimized pane: one thing, one figure, how many need the person. Presses may not reach it. */
export function widget(site: Site, w: { status?: string; title: string; right?: string; needs: number; picture?: Figure }) {
  const { Box, Text } = site.ui
  const drawn = w.picture && site.isApp ? picture(site, w.picture) : undefined
  return (
    <Box flexDirection="row" columnGap={1} alignItems="center">
      {(drawn || w.status) && <Box flexShrink={0}>{drawn ?? <Text color={look(w.status ?? '').color}>{look(w.status ?? '').glyph}</Text>}</Box>}
      <Box flexDirection="column" flexGrow={1} flexShrink={1} minWidth={0}>
        <Text weight="semibold" wrap="truncate-end" maxLines={1}>{w.title}</Text>
        {w.needs > 0 && <Text color="warning" size="footnote">{site.L.needYou(w.needs)}</Text>}
      </Box>
      {w.right && <Box flexShrink={0}><Text tabular>{w.right}</Text></Box>}
    </Box>
  )
}

/** What an older Claude Code draws, which refuses a tree holding a prop it does not know: the words alone. */
export const plain = ({ Box, Text }: Ui, lines: string[]) => (
  <Box flexDirection="column">
    {lines.filter(Boolean).map(line => (
      <Text>{line}</Text>
    ))}
  </Box>
)
