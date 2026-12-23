// SPDX-License-Identifier: Apache-2.0
export type AgentRun = {
  id: string
  agentId?: string
  /** The agent that spawned this one; absent when the main conversation did. */
  parentAgentId?: string
  type: string
  family: string
  description: string
  model?: string
  /** From the prompt's `[route-work] shape=…` line, when it has one. */
  shape?: string
  /** The model that line asked for, compared with `model` to flag a run on another line. */
  askedModel?: string
  effort?: string
  /** `stopped` was aborted; `failed` ended on an error or a refusal. */
  status: 'running' | 'done' | 'stopped' | 'failed'
  startedAt: number
  endedAt?: number
  contextTokens: number
  tokens: number
  steps: number
  costUsd: number
}

declare module 'claude-code' {
  interface PluginState {
    'delegation': { agents: Shaped<AgentRun[]>; now: Shaped<number>; isDoneOpen: Shaped<boolean>; hidden: Shaped<string[]> }
  }
}
