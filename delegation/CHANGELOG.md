# delegation

## 0.5.0

### Minor Changes

- 6d565c4: The Agents pane and the Plan run pane are redrawn in one order — what needs you, what runs, what waits, what ended — in the theme's colours, with a form of their own when minimized. A failed or stopped agent stays in view and says so; an open question of a plan run is shown in full; a halted track reads as paused, not failed. The Plan run band leaves once nothing can move, takes no digit key, and no longer polls. Where another plugin already holds the pane's command, the mod stands aside instead of failing to start.

### Patch Changes

- f75039d: Finished agents keep their figures in the Agents pane, faded and still, in a list that starts open and folds away.
- 7e693fd: The Plan run pane lists the open questions before the parked tracks, and the README says what the pane cuts and where a question is answered. The `delegation` README describes the list of finished agents as it is drawn now.

## 0.4.1

### Patch Changes

- 1fcab1a: Opus 5.6 and Sonnet 5.6: the Agents pane prices them and shows their context use. `route-work` names them, records that an effort change keeps the cache on Sonnet 5.5 and later and on Haiku 5.5 too, and lists their default effort. The `Agent` call's `effort` parameter is documented, starting on Sonnet 5.6 is limited to work that needs at most `high`, and the pane prices Fable 5 cache reads at the published USD 1.

## 0.4.0

### Minor Changes

- 1d11635: Draw the session's subagents in the interface: a pane, opened at the first subagent or by the `agent-tree` command, with one pixel figure per agent family, children indented under the agent that spawned them, and a finish and badge per model cost tier, plus model, effort, context, tokens, estimated cost, steps and time on each row. The shape and effort of a prompt's `[route-work]` line show on its row; an agent running on another model line than that line asked for is flagged on its row and, while it runs, in a band above the prompt. A `language` option draws the pane in English or Brazilian Portuguese.

### Patch Changes

- 1b3b668: `audit-delegations`: `agent-runs.mjs` no longer records whether a dispatch asked for `run_in_background`, a parameter the Agent tool no longer offers.
- b36197d: Draw a generic subagent (`general-purpose`, an unknown name) that spawns subagents of its own as a lead, with the flag, instead of a plain figure. Show the Agents pane in the README with a recording of a staged session, name it in the opening and the catalog, move its Claude Code requirement under Requirements, and credit the avatars' inspiration, `savvy-progress` by JohnnyVizz.
- 43bc2f1: `route-work`: the lineup facts move from Fable 5.1 to Fable 5.2 — effort keeps the cache on it, it defaults to `medium` in Claude Code and `high` on the Claude API, and the rule against routing a subagent above `opus` now states its reason as cost (Fable 5.2 at twice Opus 5.5 per token).

## 0.3.0

### Minor Changes

- bbb585b: Each plugin now ships a root `plugin.json` in the Agent Plugins 1.0 format, so Codex, Copilot CLI, Cursor and Antigravity load its skills (and, in Antigravity, its agents) without a conversion step. The `.codex-plugin/plugin.json` fallback is gone: Codex reads the root manifest. Plugins with subagents also carry a generated Cursor layer, so Cursor loads their agents. Hooks stay Claude Code only. Copilot CLI prefers the root manifest over `.claude-plugin/plugin.json`, so a Copilot install of `delegation` or `publishing` now receives skills only, without agents or hooks.

## 0.2.1

### Patch Changes

- b603176: `audit-delegations` points at the catalog repository by its new name, `entelekheia-ai/skills`.

## 0.2.0

### Minor Changes

- e0826d0: The `plan-scout`, `blind-run` and `reviewer` agents, and the read-only guard they share, shipped as the plugin's own `PreToolUse` hook because Claude Code ignores a plugin agent's `hooks:` field.
- 5358e9f: `audit-delegations` mines your past sessions for delegations briefed again and again and turns each recurring role into a tested subagent; the `miner` agent does its mining, read-only.
- b6dce54: Add the `fact-sheet` agent, so a plan or design can rest on a read-only census of the current code, every claim addressed by `file:line`.
- 0185931: First release: the `route-work` skill.
- 77fe664: Add the `hand-off` and `work-a-task` skills and the `implementer` agent, so the whole prepare-dispatch-verify-commit-review-merge loop for delegated work — not only where it runs — has a home in this plugin.

### Patch Changes

- dbb5756: `blind-run` follows any written procedure — a README's quickstart, a setup guide, a runbook, a plan track's spec — not only a skill; `plan-scout` also fires before building something that has no plan.
- 05f1f78: `audit-delegations` and `miner` count the distinct tasks a long session carried, keep a renamed agent as one role, and send a role that already has a definition to `review`; `implementer` changes no state outside the worktree that outlives the run.
- 7eff100: `implementer` says how to build a fixture git repository the read-only guard lets through: in a script run with `sh`.
- 9108398: `audit-delegations` and `miner` state one evidence rule, the distinct task, with a test for telling a fan-out from separate tasks; `--calls` prints each call to the minute.
