// SPDX-License-Identifier: Apache-2.0
// The mod of this plugin: a pane with the session's subagents, and a band above the prompt while one of them runs
// on another model than it was asked for.
import type { Register } from 'claude-code'

import { agentsBand, registerAgents, startAgents } from './agents'
import { STRINGS, type Strings } from './strings'

export const register: Register = (on, options) => {
  registerAgents(on, (STRINGS[String(options.language)] ?? STRINGS.en) as Strings)

  on('session.start', async ($, e, next) => {
    const started = await next(e)
    await startAgents($)
    return started
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)
    return (await agentsBand($, $.ui.resolve(e))) ?? next(e)
  }).catch((_, e, next) => next(e))
}
