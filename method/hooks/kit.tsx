// SPDX-License-Identifier: Apache-2.0
// What the pane and the band share: what a status means, how outside text is cleaned, and the row, the section, the
// card and the level every one of them is made of.
import type { EngineInterface } from 'claude-code'

import { L } from './strings'

export type Ui = ReturnType<EngineInterface['ui']['resolve']>
/** Where a tree is drawn. `isApp` is every surface but the terminal: proportional text, sizes and figures. */
export type Site = { ui: Ui; isApp: boolean }
export const siteOf = (ui: Ui, surface: string): Site => ({ ui, isApp: surface !== 'terminal' })

// ── What a status means: every pane, band and surface asks `look` ───────────

export type Color = 'success' | 'suggestion' | 'warning' | 'error' | 'inactive'
export type Look = { glyph: string; color: Color }

const LOOKS: Record<string, Look> = {
  running: { glyph: '●', color: 'suggestion' },
  done: { glyph: '✓', color: 'success' },
  parked: { glyph: '?', color: 'warning' },
  needs: { glyph: '?', color: 'warning' },
  waiting: { glyph: '○', color: 'inactive' },
  runnable: { glyph: '○', color: 'inactive' },
  // The run ended with the track not done: handed over, or out of budget. Not a failure.
  halt: { glyph: '⏸', color: 'inactive' },
}
/** A status this version does not know is neutral, never a failure. */
export const look = (status: string): Look =>
  Object.hasOwn(LOOKS, status) ? (LOOKS[status] as Look) : { glyph: '·', color: 'inactive' }

// ── Text and figures ────────────────────────────────────────────────────────

/** One line, cut, without control, bidirectional or invisible characters: the state file is outside text. */
export function clean(value: unknown, max = 200): string {
  if (typeof value !== 'string') return ''
  const letters = [...value.replace(/[\p{C}\p{Zl}\p{Zp}\p{DI}⠀\s]+/gu, ' ').trim()]
  return letters.length > max ? `${letters.slice(0, max - 1).join('')}…` : letters.join('')
}
export const joined = (...parts: (string | undefined | false)[]) => parts.filter(Boolean).join(' · ')
// ── The pieces ──────────────────────────────────────────────────────────────

type Row = {
  id: string
  status: string
  title: string
  /** Read in full to act on it, so it wraps. */
  isLong?: boolean
  /** The one figure at the right; it never gives way to the title. */
  right?: string
  /** The second line: a success has none. */
  sub?: string
  /** The second line's colour when it says what is wrong. */
  subColor?: Color
  subRight?: string
}

export function row(site: Site, r: Row) {
  const { Box, Text } = site.ui
  const { glyph, color } = look(r.status)
  const small = site.isApp ? ({ size: 'footnote' } as const) : {}
  return (
    <Box key={r.id} flexDirection="row" alignItems={r.sub && !r.isLong && site.isApp ? 'center' : 'flex-start'} columnGap={1}>
      <Box flexShrink={0}><Text color={color}>{glyph}</Text></Box>
      <Box flexDirection="column" flexGrow={1} flexShrink={1} minWidth={0}>
        <Box flexDirection="row" columnGap={1} justifyContent="space-between">
          <Box flexShrink={1} minWidth={0}>
            {r.isLong ? <Text wrap="wrap" maxLines={4}>{r.title}</Text> : <Text wrap="truncate-end" maxLines={1}>{r.title}</Text>}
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
export function card(site: Site, c: { status: string; title: string; right?: string; sub?: string }) {
  const { Box, Text } = site.ui
  const { glyph, color } = look(c.status)
  return (
    <Box flexDirection="column" rowGap={site.isApp ? 0.6 : 0} borderStyle="round" borderColor="promptBorder" paddingX={1} paddingY={site.isApp ? 0.7 : 0}>
      <Box flexDirection="row" columnGap={1} alignItems={site.isApp ? 'center' : 'flex-start'}>
        <Box flexShrink={0}><Text color={color}>{glyph}</Text></Box>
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
    </Box>
  )
}

export function toggle({ ui }: Site, key: string, what: string, isOpen: boolean, onPress: () => Promise<unknown>) {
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
export function widget(site: Site, w: { status?: string; title: string; right?: string; needs: number }) {
  const { Box, Text } = site.ui
  return (
    <Box flexDirection="row" columnGap={1} alignItems="center">
      {w.status && <Box flexShrink={0}><Text color={look(w.status).color}>{look(w.status).glyph}</Text></Box>}
      <Box flexDirection="column" flexGrow={1} flexShrink={1} minWidth={0}>
        <Text weight="semibold" wrap="truncate-end" maxLines={1}>{w.title}</Text>
        {w.needs > 0 && <Text color="warning" size="footnote">{L.needYou(w.needs)}</Text>}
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
