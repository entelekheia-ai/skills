# writing

**Hold a repository to its own glossary.** `writing` reads the glossary a repository keeps and reports,
at `file:line`, every place its prose or its code identifiers depart from it.

<p align="center">
  <a href="#what-it-reports">What it reports</a> ·
  <a href="#install">Install</a> ·
  <a href="#usage">Usage</a> ·
  <a href="skills/vocabulary-review/references/glossary-shape.md">Glossary shape</a> ·
  <a href="../README.md">The catalog</a>
</p>

```console
$ python3 glossary.py retired docs/reference/glossary.md
docs/design.md:4: retired 'client' (glossary: 'customer') | The client pays on delivery.
docs/design.md:5: retired 'zone' (glossary: 'region') | Each zone keeps its own price list.
src/checkout.ts:2: retired 'shopping cart' (glossary: 'order') | export function shoppingCartToOrder(n: number) { return n * customerId; }
$ python3 glossary.py coined docs/reference/glossary.md
project/plans/001-pricing.md:3: coined 'ledger' has no glossary row | The **ledger** records each order; the **customer** pays.
$ python3 glossary.py pairs docs/reference/glossary.md --second-lang '*.pt-br.md'
docs/pt/design.pt-br.md:3: 2nd-language file uses 'customer', glossary pairs it with 'cliente' | Todo customer tem uma conta.
```

<sub>The script run on this plugin's own test fixture. The skill reads these lines in context, adds the
two kinds no count can settle, and writes the report.</sub>

A project's words drift while it is built. A word the team retired comes back in a new file, a plan
coins a term in bold that nobody files, one word ends up meaning three things, and the translated docs
keep a pairing the source dropped. Each change is small; together they make the project hard to read
for anyone who was not there. A glossary only helps if something checks the repository against it, and
this is that check.

## What it reports

1. Retired words that came back.
2. Terms a plan, RFC or ADR coins in bold with no glossary entry.
3. One word used for several things.
4. Several words for one thing.
5. Drift between a language pair, such as English docs and their Portuguese translation.

Identifiers are split before matching, so `getCustomerId` counts as *get customer id* and a retired word
inside a function name is found. For (3) and (4) the report suggests the meaning the word has in the
field the repository belongs to, unless the glossary's own rule says otherwise.

## Install

```sh
claude plugin marketplace add entelekheia-ai/skills
claude plugin install writing@entelekheia
```

The skill alone, in any agent that reads skills:

```sh
npx skills add entelekheia-ai/skills
```

## Usage

| Entry point | Use it when |
|---|---|
| `/writing:vocabulary-review` | A plan closes, a branch that renames things or adds docs goes to review, someone says the project's vocabulary is hard to follow, or a glossary is being started. |
| `writing:vocabulary-reviewer` | The same review as a subagent: read-only, on Sonnet at medium effort, returning the report. Optional; the skill works without it. |

The repository supplies the glossary: a Markdown table (or CSV, JSON, YAML) with the columns `term`,
`kind`, `definition`, `other-language`, `code`, `aliases`, `retired`, `source`. The
[glossary shape](skills/vocabulary-review/references/glossary-shape.md) has the columns, an example, how
to start one from nothing, and a gate that fails a branch when a retired word comes back.

## Requirements

Python 3.9+ and `git`. Nothing else is installed.

## License

[Apache-2.0](../LICENSE)
