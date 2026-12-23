// SPDX-License-Identifier: Apache-2.0
export type Track = {
  name: string
  /** What a person would call it: the title in its own name, its task's name when no other track shares it, or `name`. */
  title: string
  /** The short name beside a title taken from elsewhere; empty when `title` is the name. */
  id: string
  status: string
  by: string
  commits: number
  /** The tracks it depends on that are not done. */
  blockers: string[]
}
/** `none` is no state file; `unreadable` is one that could not be read, which is never the same as nothing to show. */
export type Phase = 'none' | 'unreadable' | 'active'
export type Run = {
  phase: Phase
  plan: string
  /** The time of the last write, `HH:MM`. */
  at: string
  tracks: Track[]
  /** The open ones only. */
  questions: Question[]
  areLearningsRouted: boolean
}
export type Question = { text: string; track: string }

declare module 'claude-code' {
  interface PluginState {
    method: { run: Shaped<Run>; isRunDoneShown: Shaped<boolean> }
  }
}
