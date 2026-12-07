// SPDX-License-Identifier: Apache-2.0
// Runs scripts/glossary.py against tests/fixture copied into a throwaway git repository.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const script = join(here, "..", "skills", "vocabulary-review", "scripts", "glossary.py");
const repo = mkdtempSync(join(tmpdir(), "glossary-"));
const git = (...a) => execFileSync("git", a, { cwd: repo, stdio: "pipe" }).toString();
cpSync(join(here, "fixture"), repo, { recursive: true });
git("init", "-q", "-b", "main");
git("-c", "user.name=t", "-c", "user.email=t@t", "add", ".");
git("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "base");
const G = "docs/reference/glossary.md";
const run = (...a) => spawnSync("python3", [script, ...a], { cwd: repo, encoding: "utf8" });

test("split turns identifiers into words", () => {
  const out = run("split", "customerId", "order_total", "ORDER_LIMIT").stdout;
  assert.match(out, /customerId: customer id/);
  assert.match(out, /order_total: order total/);
  assert.match(out, /ORDER_LIMIT: order limit/);
});

test("retired exits 1 and names each planted word at file:line, identifiers included", () => {
  const r = run("retired", G);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /docs\/design\.md:4: retired 'client'/);
  assert.match(r.stdout, /docs\/design\.md:5: retired 'zone'/);
  assert.match(r.stdout, /src\/checkout\.ts:2: retired 'shopping cart'/);
});

test("a retired identifier matches only as the identifier", () => {
  writeFileSync(join(repo, "g2.csv"), "term,retired\norder,shoppingCart\n");
  const out = run("retired", "g2.csv").stdout;
  assert.match(out, /src\/checkout\.ts:2/, "shoppingCartToOrder contains the identifier");
  writeFileSync(join(repo, "g3.csv"), "term,retired\norder,cartTotal\n");
  writeFileSync(join(repo, "prose.md"), "The cart total is shown.\n");
  assert.doesNotMatch(run("retired", "g3.csv", "--paths", "prose.md").stdout, /prose\.md/);
});

test("coined lists bold terms in plans with no row, and skips known ones", () => {
  const out = run("coined", G).stdout;
  assert.match(out, /project\/plans\/001-pricing\.md:3: coined 'ledger'/);
  assert.doesNotMatch(out, /coined 'customer'/);
  assert.doesNotMatch(out, /lattice/, "a folder whose name merely contains 'plan' is not a record folder");
});

test("uses marks code and prose hits", () => {
  const out = run("uses", G, "--term", "customer").stdout;
  assert.match(out, /src\/checkout\.ts:1: \[code 'customerId', code, 1st\]/);
  assert.match(out, /docs\/design\.md:3: \[term 'customer', prose, 1st\]/);
});

test("pairs flags an untranslated term in the second language", () => {
  const out = run("pairs", G, "--second-lang", "*.pt-br.md").stdout;
  assert.match(out, /docs\/pt\/design\.pt-br\.md:3: 2nd-language file uses 'customer'/);
});

test("--diff sees only the branch's added lines", () => {
  git("checkout", "-q", "-b", "feature");
  writeFileSync(join(repo, "docs/new.md"), "A zone appears.\nAll fine here.\n");
  git("add", ".");
  git("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "f");
  const r = run("retired", G, "--diff", "main");
  assert.equal(r.status, 1);
  assert.match(r.stdout, /^docs\/new\.md:1: retired 'zone'/);
  assert.doesNotMatch(r.stdout, /docs\/design\.md/);
  git("checkout", "-q", "main");
  const h = run("retired", G, "--diff", "main", "--head", "feature");
  assert.match(h.stdout, /^docs\/new\.md:1: retired 'zone'/, "--head reads a branch that is not checked out");
});

test("csv and yaml glossaries parse to the same rows", () => {
  writeFileSync(join(repo, "g.csv"), "term,other-language,retired\nregion,região,\"zone, area\"\n");
  writeFileSync(join(repo, "g.yaml"), "- term: region\n  other-language: região\n  retired: [zone, area]\n");
  const a = JSON.parse(run("parse", "g.csv").stdout)[0];
  const b = JSON.parse(run("parse", "g.yaml").stdout)[0];
  assert.deepEqual(a.retired, ["zone", "area"]);
  assert.deepEqual(b.retired, a.retired);
  assert.deepEqual(b["other-language"], ["região"]);
});
