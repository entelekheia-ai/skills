# delegation

**Decide where delegated work runs, on which model, and carry it across the hand-off.** `delegation`
picks between the main loop, one subagent and a Workflow fan-out, routes to a model and effort tuned to
the work, carries a piece of work across a phase boundary (worktree, dispatch, verify, commit, review,
follow-up), and gives an implementer or reviewer subagent the task-file contract it needs to work from a
spec instead of a fresh brief each time. While they work, a pane beside the chat shows each subagent, who
spawned it, the model it runs on and what it costs.

<p align="center">
  <img src="../assets/delegation-agents-pane.gif" width="522" alt="The Agents pane during a staged session: a general-purpose lead with an implementer nested under it and an Explore nested under that, flagged in orange because its route-work line asked for Haiku and it runs on Opus; a fact sheet on Fable drawn in gold with $$$$; finished agents dimmed with a check mark.">
</p>
<p align="center"><sub>A staged session with sample data, drawn by the mod's own code. See <a href="#interface">Interface</a>.</sub></p>

## Skills

| Command | Fires when |
|---|---|
| `/delegation:route-work` | About to delegate to a subagent or write a Workflow script; deciding whether a task needs agents at all; choosing a session's starting model or how to raise capacity mid-session; a delegation surprised you. |
| `/delegation:hand-off` | A subagent has just returned; about to dispatch the next phase of a change; deciding whether a review finding stands; worktrees from earlier phases may be left over. |
| `/delegation:audit-delegations` | The same kind of brief keeps being written from scratch, before writing another long delegation prompt, when asked whether something should be an agent, or when an existing agent definition needs repair after a run surprised. |
| `work-a-task` | Not user-invocable — preloaded into (or named in the brief of) an implementer or reviewer subagent whenever its brief names a task, story, ticket or issue note file. |

## Agents

| Agent | What it does |
|---|---|
| `delegation:plan-scout` | Finds, read-only, what already exists — CLI flags, library APIs, existing skills and scripts — that a plan-in-progress should reuse instead of rebuilding. |
| `delegation:blind-run` | Carries out a written procedure exactly as written, on real work, having seen none of the session that wrote it, and reports where the text fell short. |
| `delegation:reviewer` | Reviews a diff, branch or design document adversarially and read-only, with every finding reproduced by a probe or pinned to `file:line`. |
| `delegation:implementer` | Implements one well-specified change inside one named repository and worktree, behind that repository's own gate. |
| `delegation:fact-sheet` | Reads one or more subsystems and returns a fact sheet where every claim carries a `file:line`, read-only. |
| `delegation:miner` | Mines a repository's past sessions for delegations that recur, and reports each role's fixed and variable halves, read-only. |

## Hooks

A `PreToolUse` hook on `Bash`, `Edit`, `Write` and `NotebookEdit` limits every agent above to git's
read-only subcommands (no `add`, `commit`, `checkout`, `reset` and their kin); `plan-scout`, `reviewer`,
`fact-sheet` and `miner` are further confined to writing only under a temporary directory, while
`blind-run` and `implementer` write files where their own brief says. The hook acts only when the call
comes from one of this plugin's agents and otherwise steps aside immediately.

## Interface

A mod draws the session's subagents in the Claude Code interface. It opens a pane by itself at the first
subagent, and the `agent-tree` command opens it again.

| What | How it shows |
|---|---|
| Who works | One pixel figure per family, picked from the agent's name: a reviewer with a magnifier, a builder with a hammer, a reader with a clipboard, a runner blindfolded, a lead with a flag, a miner with a pickaxe, an author with paper and pen, a strategist with a map. An agent with a new name finds its family without an edit, and a generic one that spawns subagents of its own is drawn as a lead. |
| Who spawned whom | A subagent spawned by another subagent sits indented under it, as a tree. A tree stays under **running** while any agent in it runs. |
| What it costs | The finish of the figure and a badge follow the model's output price: matte and `$` for the cheapest tier, a sheen and two antenna dots for `$$$`, a gold outline with sparkles for `$$$$`. Each row adds the model that actually ran, its effort, the context in use, tokens, an estimated cost, steps and time. |
| What it was sent to do | When the prompt opens with the line `/delegation:route-work` asks for, `[route-work] shape=<shape> model=<model> effort=<effort>`, the row shows that shape and effort. |
| A run on the wrong model | When that line asked for one model line (`haiku`, say) and the agent runs on another (an Opus inherited from the session), the row reads **⚠ asked haiku** and the totals count the mismatches. While such an agent runs, a band above the prompt names it, with **Agents** to open the pane and **Hide** to dismiss it; it shows nothing otherwise. |

The pane speaks English or Brazilian Portuguese: set the plugin's `language` option to `en` (the default)
or `pt-BR` in the config menu. The prices are list prices kept in the mod itself; a model missing from
that table shows no cost, and its tier falls back to its name. On the desktop app and VS Code the rows
are drawn; in the terminal the same rows are text. Animation stops when the system asks for reduced
motion.

## Requirements

`node` on `PATH` (the hook that enforces the read-only guard runs on it; without it, a call from a
read-only agent is refused rather than let through unchecked).

The pane needs a Claude Code release with mods; on an older one the skills, agents and hook work as
before, and nothing is drawn.

## Install

```sh
claude plugin install delegation@entelekheia
```

## Credits

The pixel avatars of the Agents pane are inspired by the animated subagent figures of
[`savvy-progress`](https://github.com/JohnnyVizz/claude-kit/tree/main/plugins/savvy-progress), by
[JohnnyVizz](https://github.com/JohnnyVizz), in [claude-kit](https://github.com/JohnnyVizz/claude-kit)
(MIT). The figures, families, tree and cost tiers here are drawn anew.
