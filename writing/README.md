# writing

**Keep a repository's words consistent with its own glossary.** `writing` reads the glossary a
repository keeps and reports, with `file:line`, where its prose and code identifiers depart from it.

## Skills

| Command | Fires when |
|---|---|
| `/writing:vocabulary-review` | A plan closes, a branch that renames things or adds docs goes to review, someone says the project's vocabulary is hard to follow, or a glossary is being started. |

## Agents

| Agent | Does |
|---|---|
| `writing:vocabulary-reviewer` | Runs `vocabulary-review` read-only, on Sonnet at medium effort, and returns the report. Optional: the skill works without it. |

## What it reports

1. Retired words that came back.
2. Terms a plan, RFC or ADR coins in bold with no glossary entry.
3. One word used for several things.
4. Several words for one thing.
5. Drift between a language pair, such as an English source and its Portuguese translation.

Identifiers are split before matching, so `getCustomerId` counts as *get customer id*.

## The glossary

A Markdown table (or CSV, JSON, YAML) with the columns `term`, `kind`, `definition`, `other-language`,
`code`, `aliases`, `retired`, `source`. The shape, an example, and a recipe for a gate that fails on a
retired word are in
[`skills/vocabulary-review/references/glossary-shape.md`](skills/vocabulary-review/references/glossary-shape.md).

## Requirements

Python 3.9+ and `git`.
