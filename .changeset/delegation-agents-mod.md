---
"delegation": minor
---

Draw the session's subagents in the interface: a pane, opened at the first subagent or by the `agent-tree` command, with one pixel figure per agent family, children indented under the agent that spawned them, and a finish and badge per model cost tier, plus model, effort, context, tokens, estimated cost, steps and time on each row. The shape and effort of a prompt's `[route-work]` line show on its row; an agent running on another model line than that line asked for is flagged on its row and, while it runs, in a band above the prompt. A `language` option draws the pane in English or Brazilian Portuguese.
