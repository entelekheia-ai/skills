---
name: vocabulary-review
description: "Review a repository's words against the glossary it keeps — retired words that came back, terms a plan or RFC coins in bold with no glossary entry, one word used for several things, several words for one thing, and drift between a language pair — each finding with file:line. Use when closing a plan, before reviewing a branch whose docs or names changed, when a reader says the project's vocabulary is hard to follow, or when starting a glossary."
user-invocable: true
user_invocable: true
---

# vocabulary-review

Run at a plan's closure, or on a branch before review, this compares what the repository writes — prose
and code identifiers both — against the glossary the repository keeps, and ends with a report of every
departure, each at its `file:line`.

**This skill fits neither kind.** It measures and reports: a second run reads the sources again and
writes a fresh report, repairing nothing and recording nothing. Fixing what it finds is a separate edit
the maintainer decides on, because whether a glossary row is still right is part of the finding.

This text is written for Sonnet, the model of the agent that preloads it; it also runs inline on the
session's model. `glossary.py` below means `${CLAUDE_SKILL_DIR}/scripts/glossary.py`, run with
`python3` from the repository root. It needs only Python 3 and `git`, and it never writes.

## Step 1 — Find the glossary

Use the path the caller gave, inside the repository or outside it (a seed glossary written for one run is a glossary). Otherwise look for `docs/reference/glossary.md`, then `GLOSSARY.md`, then
any `glossary.*` that `git ls-files` lists. A glossary may be Markdown, CSV, JSON or YAML; its columns are
in [references/glossary-shape.md](references/glossary-shape.md).

Check it parses before anything else:

```sh
python3 glossary.py parse <GLOSSARY> | head -40
```

**No glossary at all** ends the review here. Say so, point at the shape reference, and offer a seed: build the one-row
seed file that reference's *Starting a glossary* section shows, outside the repository, run `uses` on it
with the words the caller names, and propose rows from what it prints. Proposing is the whole job in that case; writing
the file is the maintainer's.

## Step 2 — Choose the scope

| The caller asked about | Scope flags |
|---|---|
| a branch, a plan's closure, "what changed" | `--diff <BASE>` — added lines since the merge-base with BASE; with no BASE, the remote's default branch |
| a branch other than the one checked out | `--diff <BASE> --head <BRANCH>` — the same, read from git without a checkout; use it instead of opening another branch's worktree |
| named docs or folders | `--paths <P> ...` |
| the whole repository | no flag (every tracked file) |

Add `--second-lang '<GLOB>'` when the repository keeps a second language (a `.pt-br.md` suffix, a `docs/pt/`
folder). When names do not say, open the candidate files and list the second-language ones by content;
one `--second-lang` per pattern, and say in the report which you chose, and `--exclude '<GLOB>'` for generated or vendored files that
would drown the report (lockfiles, `dist/`, fixtures that quote retired words on purpose). Find
generated files before the first run — `git check-attr linguist-generated -- <files>`, names like
`*.gen.*`, and the largest entries of `git diff --stat` — since a generated copy of a source doubles every
count it touches.

To find second-language files by content, count accented letters per file and read the top of the
list: `git ls-files -z | xargs -0 grep -c '[ãçéêõóáíú]' | sort -t: -k2 -nr | head`.

**The diff scope sees added lines only.** A retired word that survives in an untouched line is outside a
`--diff` review by design; say so in the report when the caller asked about the whole state.

## Step 3 — Collect the mechanical findings

```sh
python3 glossary.py retired <GLOSSARY> <SCOPE>     # (a) exit 1 when any retired word is present
python3 glossary.py coined  <GLOSSARY> <SCOPE>     # (b) bold terms in plans, RFCs, ADRs with no row
python3 glossary.py pairs   <GLOSSARY> <SCOPE> --second-lang '<GLOB>'   # (e) only with a second language
```

Every hit is already `file:line`. Matching splits identifiers — `getCustomerId` is read as *get customer
id* — and accepts a plural `s`/`es`, so a retired word inside a function name is a hit too.

Read each hit's context before reporting it. Three hits are not findings: a line that quotes the word in
order to retire it (a changelog, the glossary's own history, a migration note), a different sense of the
same letters (a retired *zone* versus a time *zone*), a match inside an external API name the
repository cannot rename, and a match inside a path or file name (a link to `012-the-sand-surface.md` is
not a use of *surface*). A retired word written as an identifier (`groundMap`) matches only that
identifier; written as words (`ground map`), it matches prose and split identifiers both. Report those as *dismissed*, with the reason, so the next run's reader sees
they were looked at.

`coined` looks in files under a folder named `plans`, `rfc`/`rfcs`, `adr`/`adrs`, `decisions` or
`proposals`. When the repository keeps its design records elsewhere, pass `--coin-glob '<GLOB>'`
(matched against the whole path).

Most bold text is emphasis, not a coined term, and `coined` cannot tell them apart beyond a short list
of function words. Keep a bold phrase as a candidate when it is a noun phrase that names a thing the
document goes on to use (it recurs, in bold or not, or it appears in a heading or an identifier);
dismiss the rest as *emphasis* in one line with the count, not one line each. Counting recurrences
first saves the reading: `... coined ... | sed "s/.*coined '\([^']*\)'.*/\1/" | sort | uniq -c | sort -rn`.

Two more classes are not findings for `pairs`: quoted data in the other language (test fixtures,
sample content, user-facing strings in an `i18n` file), and a pair term inside a config key or string
value the format fixes. `pairs` already ignores identifiers; it still reads strings.

## Step 4 — Judge one-word-many-things and many-words-one-thing

These two kinds are about meaning, which no count settles. `uses` gives the evidence:

```sh
python3 glossary.py uses <GLOSSARY> <SCOPE> --term '<term>' [--term ...]
python3 glossary.py uses <GLOSSARY> <SCOPE> --word '<word>' [--word ...]
```

Each line is tagged with the form matched (`term`, `alias`, `other-language`, `code`, `retired`, or a
free `word`), whether it was in prose or code, and the file's language. The tag says which spelling
matched, never which sense: an alias or an identifier that carries most of a term's lines is itself a
lead for (c) or (d).

The output's first line counts lines per term. On a whole-repository scope it runs to thousands of
lines: redirect it to a file outside the repository, read the counts, and pass `--limit N` (first N
lines per term) or one `--term` at a time to read a term's lines.

- **(c) One word, several things.** For each term, read its lines and sort them by what the word refers
  to there. More than one referent is a finding: list each sense with two or three `file:line` examples,
  and say which one the glossary's definition names. Start with the terms whose lines span both prose
  and code, and with short common words; those collide most.
When two rows share an `other-language` word, a hit on that word is tagged under whichever row the
script reads; read such hits as belonging to both rows, and suggest giving each meaning its own pair.

- **(d) Several words, one thing.** Look for a word that sits where a term should, in lines that say the
  same thing about the same object. Candidates are the bold words `coined` printed and any word the
  caller names; check them with `--word`. A synonym already in the row's `aliases` is accepted and is
  not a finding.

Spend the judgement on the terms the scope actually touches. On a `--diff` scope, the terms with hits in
the added lines; on a whole-repository scope, start with the ten terms with the most lines.

## Step 5 — Write the report

One section per kind, in this order: retired words, coined terms without a row, one word for several
things, several words for one thing, language-pair drift, then *dismissed*. Each finding is one line:
`file:line` — what was found — what the glossary says.

Under (c) and (d), end each finding with a suggestion. **The default suggestion is the meaning the word
has in the segment the repository belongs to** — the field its readers come from (a rendering engine,
a payments service, a compiler): that sense keeps the word, and every other sense gets a new name.
Under (d), the suggestion is the word that segment uses for the thing. Name the segment and, where you
can, one well-known source that uses the word that way (a standard, a major library's documentation),
so the maintainer can check the claim. Two cases change the suggestion:

- **The glossary's selection rule** (the paragraph above its table) says otherwise: follow the rule and
  say so.
- **The word names a concept of the project's own**, with no meaning in the segment: the project keeps
  it, and the suggestion renames the senses that collide with it.

When the segment has no settled meaning for the word, or gives it two, write *for the maintainer* and
why.

End with the scope that ran (the flags, the base and its merge-base commit when `--diff`), the glossary
path, and what this run could not see: untouched lines on a diff scope, files excluded, a second language
not declared.

Write nothing to the repository. A proposed glossary row goes in the report as a row the maintainer can
paste.

## Checklist

- [ ] The glossary was found and `parse` printed its rows, or the run stopped and said there is none
- [ ] The scope is stated in the report, with the merge-base commit on a `--diff` run
- [ ] Every finding carries `file:line`
- [ ] Each `retired` and `coined` hit was read in context; non-findings are listed as dismissed with a reason
- [ ] (c) and (d) name the senses or words with examples, and end with a suggestion: the segment's meaning, the glossary's rule, or *for the maintainer* with why
- [ ] What the run could not see is stated
- [ ] Nothing in the repository was written

## ⟳ After every use: review this skill

A finding kind the script reported wrong, a hit class Step 3 should dismiss and does not name, or a
scope the table in Step 2 lacks is corrected in the step it belongs to, in this file. Say so when a run
produced no edit.

Verified against: Python 3.9+ standard library, git 2.39+, on 2026-12-07.
