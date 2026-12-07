# The glossary file

One row per term. The repository chooses where it lives; `docs/reference/glossary.md` is the default the
skill looks for, then `GLOSSARY.md`.

## Columns

| Column | Holds | Several values |
|---|---|---|
| `term` | The preferred word, in the glossary's primary language | no |
| `kind` | A short label the repository uses: `concept`, `component`, `role`, `unit`, `domain` | no |
| `definition` | One sentence | no |
| `other-language` | The paired term in the second language; empty when the project writes one language | yes |
| `code` | Identifiers that name it (`customerId`, `ORDER_LIMIT`) | yes |
| `aliases` | Synonyms the project accepts | yes |
| `retired` | Words that must not come back for this meaning | yes |
| `source` | Where the term is normative: `file#anchor` or `file:line` | no |

Several values are separated by commas. Backticks around a value are ignored. Column names may also be
written `other language`, `identifiers`, `accepted aliases`, `retired words`, `normative source`.

## The selection rule

Write, above the table, the rule that picks `term` when two words compete. The reviewer quotes it when
it recommends a word, and asks the maintainer when the rule does not decide. A common rule:

> The preferred term is the meaning the field's established vocabulary gives the word, so a reader from
> outside the project recognises it. The project's own domain concepts keep their names.

## Example (Markdown)

```markdown
| term | kind | definition | other-language | code | aliases | retired | source |
|---|---|---|---|---|---|---|---|
| customer | domain | A person or company that buys from us. | cliente | `customerId`, `customer_id` | account holder | client, buyer | docs/domain.md#customer |
| order | domain | A customer's request to buy one or more items. | pedido | `OrderService`, `ORDER_LIMIT` | purchase | basket | docs/domain.md#order |
| invoice | domain | A request for payment sent to a customer. | fatura | `InvoiceId` | bill | statement | docs/billing.md |
```

## Other formats

The parser picks the format from the suffix:

- **CSV** (`.csv`): the column names as headers; quote a cell that holds commas.
- **JSON** (`.json`): a list of objects with the column names as keys, or `{"terms": [...]}`. A
  several-values column may be a list.
- **YAML** (`.yaml`, `.yml`): a flat list of mappings, one `- term: ...` per row, values as plain or
  quoted strings, several values as `[a, b]` or comma-separated. Anchors, nested mappings and multi-line
  strings are not read; export such a file to JSON or CSV.

A glossary kept in another tool is exported to one of these; nothing has to be converted by hand.

## Starting a glossary

With no glossary yet, write a one-row file with the words the review is about, all in `term`, and run
`uses` with `--word` for the rest:

```sh
printf 'term\ncustomer\n' > /tmp/seed.csv
python3 glossary.py uses /tmp/seed.csv --word client --word account
```

The lines it prints, sorted by sense, become the first rows.

## A gate for retired words

`glossary.py retired` exits 1 when any retired word is present in its scope, so a repository can fail a
check on it. On a branch, scope it to the diff so an old line does not block unrelated work:

```sh
python3 path/to/glossary.py retired docs/reference/glossary.md --diff origin/main \
  --exclude 'CHANGELOG.md' --exclude 'docs/reference/glossary.md'
```

The script is self-contained; a repository that adopts the gate vendors a copy and pins it. A repository
that already runs a spell checker or prose linter with a forbidden-word list (cspell's `flagWords`,
Vale's `substitution` rules) can generate that list from the `retired` column instead; those tools do
not read the glossary, find coined terms or check language pairs, so the review still runs.
