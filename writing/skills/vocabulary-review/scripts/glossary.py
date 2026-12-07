#!/usr/bin/env python3
# SPDX-License-Identifier: Apache-2.0
"""Evidence for a vocabulary review against a repository's own glossary. Reads, never writes.

Usage:
  glossary.py parse   GLOSSARY
  glossary.py retired GLOSSARY [SCOPE]          exit 1 when a retired word is found
  glossary.py coined  GLOSSARY [SCOPE] [--coin-glob GLOB ...]   default: files under a plans/, rfc(s)/,
                                                 adr(s)/, decisions/ or proposals/ folder
  glossary.py uses    GLOSSARY [SCOPE] [--term TERM ...] [--word WORD ...] [--limit N]
  glossary.py pairs   GLOSSARY [SCOPE]
  glossary.py split   IDENTIFIER ...

GLOSSARY is a .md (first table whose header has a `term` column), .csv, .json, or .yaml/.yml file
(a flat list of mappings; inline lists `[a, b]` or comma-separated strings).
Columns: term, kind, definition, other-language, code, aliases, retired, source.

SCOPE (default: every file git tracks under the current directory):
  --diff [BASE]        only lines added on this branch since its merge-base with BASE
                       (default: the remote's default branch, else main, else master)
  --head REF           with --diff: review REF instead of HEAD, without checking it out
  --paths P [P ...]    these files or directories (tracked files only)
  --second-lang GLOB   files in the glossary's second language (repeatable), e.g. '*.pt-br.md'
  --exclude GLOB       skip files (repeatable); the glossary file itself is always skipped

Every hit prints as `file:line: ...`. Matching splits identifiers (camelCase, PascalCase, snake_case,
kebab-case, SCREAMING_CASE) into words, lowercases, and accepts a trailing plural s/es.
"""
import csv, fnmatch, json, os, re, subprocess, sys

COLUMNS = ["term", "kind", "definition", "other-language", "code", "aliases", "retired", "source"]
LIST_COLUMNS = {"code", "aliases", "retired", "other-language"}
LETTER = r"[^\W\d_]"
TOKEN = re.compile(rf"{LETTER}[\w\-]*", re.UNICODE)
BOLD = re.compile(r"\*\*([^*\n]{2,60}?)\*\*|__([^_\n]{2,60}?)__")
RECORD_DIR = re.compile(r"^(plans?|rfcs?|adrs?|decisions?|proposals?)$", re.I)
EMPHASIS = set("""not never no must only all any each every one both either none always also just here there
where when what which who why how this that these those it its is are be was were will would should may
might can could do does did and or but if then else so as at by for from in into of on to with without
note warning important status why how before after first last new old same other every""".split())


# ---------- glossary ----------

def _norm_key(k):
    k = k.strip().strip("`*").strip().lower().replace("_", "-").replace(" ", "-")
    return {"other-language-term": "other-language", "other": "other-language", "identifiers": "code",
            "code-identifiers": "code", "accepted-aliases": "aliases", "retired-words": "retired",
            "normative-source": "source"}.get(k, k)


def _cell_list(v):
    if isinstance(v, list):
        items = v
    else:
        v = (v or "").strip()
        if v.startswith("[") and v.endswith("]"):
            v = v[1:-1]
        items = re.split(r"[,;]", v)
    out = []
    for i in items:
        i = str(i).strip().strip("`'\"").strip()
        if i and i not in {"-", "—", "–"}:
            out.append(i)
    return out


def _row(d):
    r = {c: "" for c in COLUMNS}
    for k, v in d.items():
        k = _norm_key(k)
        if k in r:
            r[k] = v
    for c in COLUMNS:
        r[c] = _cell_list(r[c]) if c in LIST_COLUMNS else str(r[c] or "").strip().strip("`*").strip()
    return r


def _md_rows(text):
    lines = text.splitlines()
    for i, line in enumerate(lines):
        if not line.lstrip().startswith("|"):
            continue
        head = [_norm_key(c) for c in line.strip().strip("|").split("|")]
        if "term" not in head or i + 1 >= len(lines) or not re.match(r"^\s*\|[\s:\-|]+\|?\s*$", lines[i + 1]):
            continue
        rows = []
        for j in range(i + 2, len(lines)):
            if not lines[j].lstrip().startswith("|"):
                break
            cells = [c.strip() for c in re.split(r"(?<!\\)\|", lines[j].strip().strip("|"))]
            rows.append((j + 1, dict(zip(head, cells))))
        return rows
    raise SystemExit("glossary: no Markdown table with a `term` column found")


def _yaml_rows(text):
    rows, cur, n = [], None, 0
    for ln, line in enumerate(text.splitlines(), 1):
        s = line.split(" #")[0].rstrip() if not line.lstrip().startswith("#") else ""
        if not s.strip() or s.strip() == "---":
            continue
        m = re.match(r"^(\s*)(- )?\s*([\w\- ]+):\s*(.*)$", s)
        if not m:
            raise SystemExit(f"glossary: line {ln}: only a flat list of mappings is read; export to CSV or JSON")
        if m.group(2):
            cur = {}
            rows.append((ln, cur))
        if cur is None:
            raise SystemExit(f"glossary: line {ln}: expected a list item `- term: ...`")
        v = m.group(4).strip()
        if len(v) >= 2 and v[0] == v[-1] and v[0] in "'\"":
            v = v[1:-1]
        cur[m.group(3)] = v
    return rows


def load_glossary(path):
    text = open(path, encoding="utf-8").read()
    ext = os.path.splitext(path)[1].lower()
    if ext == ".md" or ext == ".markdown":
        raw = _md_rows(text)
    elif ext == ".csv":
        raw = [(i + 2, d) for i, d in enumerate(csv.DictReader(text.splitlines()))]
    elif ext == ".json":
        data = json.loads(text)
        data = data.get("terms", data) if isinstance(data, dict) else data
        raw = [(i + 1, d) for i, d in enumerate(data)]
    elif ext in (".yaml", ".yml"):
        raw = _yaml_rows(text)
    else:
        raise SystemExit(f"glossary: unknown format {ext!r}; use .md, .csv, .json or .yaml")
    rows = []
    for ln, d in raw:
        r = _row(d)
        if r["term"]:
            r["line"] = ln
            rows.append(r)
    if not rows:
        raise SystemExit("glossary: no rows with a term")
    return rows


# ---------- words ----------

def split_identifier(tok):
    parts = []
    for chunk in re.split(r"[_\-]+", tok):
        parts += re.findall(r"[A-Z]+(?=[A-Z][a-z])|[A-Z]?[a-z\u00df-\u00ff]+|[A-Z\u00c0-\u00de]+|\d+|[^\W\d_]+", chunk)
    return [p.lower() for p in parts if p]


def line_words(line):
    """[(word, is_code)] in order; an identifier with 2+ parts, or with `_`/`-`/inner capitals, is code."""
    out = []
    for m in TOKEN.finditer(line):
        tok = m.group(0).strip("-")
        parts = split_identifier(tok)
        code = len(parts) > 1 or "`" in line[max(0, m.start() - 1):m.start() + 1]
        out += [(p, code) for p in parts]
    return out


def _stem(w):
    for suf in ("ies", "es", "s"):
        if w.endswith(suf) and len(w) > len(suf) + 2:
            return w[: -len(suf)] + ("y" if suf == "ies" else "")
    return w


def phrase(p):
    return [_stem(w) for w in split_identifier(p)] if p else []


def find_phrase(words, ph):
    """Indices where phrase ph (stemmed words) starts in words [(w, code)]."""
    n = len(ph)
    if not n:
        return []
    stems = [_stem(w) for w, _ in words]
    return [i for i in range(len(stems) - n + 1) if stems[i:i + n] == ph]


# ---------- scope ----------

def git(*args):
    r = subprocess.run(["git", *args], capture_output=True, text=True)
    if r.returncode:
        raise SystemExit(f"git {' '.join(args)}: {r.stderr.strip()}")
    return r.stdout


def default_base():
    try:
        ref = git("symbolic-ref", "-q", "refs/remotes/origin/HEAD").strip()
        if ref:
            return ref.replace("refs/remotes/", "")
    except SystemExit:
        pass
    for b in ("main", "master"):
        if subprocess.run(["git", "rev-parse", "-q", "--verify", b], capture_output=True).returncode == 0:
            return b
    raise SystemExit("--diff: no base given and no origin/HEAD, main or master")


def scope_lines(opts):
    """Yield (file, line_no, text)."""
    skip = set(opts["exclude"])
    def keep(f):
        if os.path.abspath(f) == opts["glossary_abs"]:
            return False
        return not any(fnmatch.fnmatch(f, g) for g in skip)
    if opts["diff"] is not None:
        base = opts["diff"] or default_base()
        head = opts["head"] or "HEAD"
        mb = git("merge-base", head, base).strip()
        cur, ln = None, 0
        for line in git("diff", "-U0", "--no-color", "--no-ext-diff", mb, head).splitlines():
            if line.startswith("+++ "):
                cur = line[6:] if line.startswith("+++ b/") else None
            elif line.startswith("@@"):
                m = re.search(r"\+(\d+)", line)
                ln = int(m.group(1)) if m else 0
            elif line.startswith("+") and cur and keep(cur):
                yield cur, ln, line[1:]
                ln += 1
        return
    files = git("ls-files", "-z", "--", *(opts["paths"] or ["."])).split("\0")
    for f in files:
        if not f or not keep(f) or not os.path.isfile(f):
            continue
        try:
            with open(f, encoding="utf-8") as fh:
                for i, line in enumerate(fh, 1):
                    yield f, i, line.rstrip("\n")
        except (UnicodeDecodeError, OSError):
            continue


def is_second(f, opts):
    return any(fnmatch.fnmatch(f, g) or fnmatch.fnmatch(os.path.basename(f), g) for g in opts["second"])


def ctx(text, width=110):
    t = text.strip()
    return t if len(t) <= width else t[: width - 1] + "…"


# ---------- commands ----------

def cmd_retired(rows, opts):
    # a retired identifier (camelCase, snake_case) matches only as that identifier, never as split prose
    table = [(phrase(w), w, r["term"]) for r in rows for w in r["retired"]]
    ident = {w for _, w, _ in table if " " not in w and len(split_identifier(w)) > 1}

    def in_one_token(text, ph):
        for m in TOKEN.finditer(text):
            parts = [(p, True) for p in split_identifier(m.group(0).strip("-"))]
            if find_phrase(parts, ph):
                return True
        return False
    keepers = {tuple(phrase(x)) for r in rows for x in [r["term"], *r["aliases"], *r["other-language"]]}
    hits = 0
    for f, ln, text in scope_lines(opts):
        words = line_words(text)
        for ph, w, term in table:
            if tuple(ph) in keepers:
                continue
            if (in_one_token(text, ph) if w in ident else find_phrase(words, ph)):
                hits += 1
                print(f"{f}:{ln}: retired '{w}' (glossary: '{term}') | {ctx(text)}")
    print(f"# {hits} retired-word hit(s)", file=sys.stderr)
    return 1 if hits else 0


def cmd_coined(rows, opts):
    known = set()
    for r in rows:
        for x in [r["term"], *r["aliases"], *r["other-language"], *r["code"], *r["retired"]]:
            known.add(tuple(phrase(x)))
    globs = opts["coin_glob"]
    seen = 0
    for f, ln, text in scope_lines(opts):
        if globs:
            if not any(fnmatch.fnmatch(f, g) for g in globs):
                continue
        elif not any(RECORD_DIR.match(seg) for seg in f.split("/")[:-1]):
            continue
        for m in BOLD.finditer(text):
            t = (m.group(1) or m.group(2)).strip().strip("`.:,;")
            words = t.split()
            if not words or len(words) > 4 or t.endswith((".", "!", "?")) or not re.match(LETTER, t):
                continue
            if tuple(phrase(t)) in known or words[0].lower() in EMPHASIS or t[0].isdigit():
                continue
            seen += 1
            print(f"{f}:{ln}: coined '{t}' has no glossary row | {ctx(text)}")
    print(f"# {seen} bold term(s) without a row", file=sys.stderr)
    return 0


def _forms(r):
    forms = [("term", r["term"])] + [("alias", a) for a in r["aliases"]]
    forms += [("other-language", o) for o in r["other-language"]] + [("code", c) for c in r["code"]]
    forms += [("retired", x) for x in r["retired"]]
    return [(kind, f, phrase(f)) for kind, f in forms]


def cmd_uses(rows, opts):
    sel = rows
    if opts["term"]:
        want = {t.lower() for t in opts["term"]}
        sel = [r for r in rows if r["term"].lower() in want]
    entries = [(r["term"], _forms(r)) for r in sel]
    entries += [(w, [("word", w, phrase(w))]) for w in opts["word"]]
    hits = {name: [] for name, _ in entries}
    for f, ln, text in scope_lines(opts):
        words = line_words(text)
        lang = "2nd" if is_second(f, opts) else "1st"
        for name, forms in entries:
            for kind, form, ph in forms:
                for i in find_phrase(words, ph):
                    where = "code" if any(c for _, c in words[i:i + len(ph)]) else "prose"
                    hits[name].append(f"{f}:{ln}: [{kind} '{form}', {where}, {lang}] {ctx(text)}")
                    break
    print("# counts: " + ", ".join(f"{n}={len(hits[n])}" for n, _ in entries))
    for name, _ in entries:
        print(f"## {name} — {len(hits[name])} line(s)")
        for h in hits[name][: opts["limit"]] if opts["limit"] else hits[name]:
            print(h)
    return 0


def cmd_pairs(rows, opts):
    if not opts["second"]:
        raise SystemExit("pairs: name the second language's files with --second-lang GLOB")
    per_file = {}
    for f, ln, text in scope_lines(opts):
        words = [(w, c) for w, c in line_words(text) if not c]  # prose only: an identifier is not translated
        second = is_second(f, opts)
        for r in rows:
            if not r["other-language"]:
                continue
            own = phrase(r["term"])
            others = [phrase(o) for o in r["other-language"]]
            if own in others:
                continue
            k = (f, r["term"])
            c = per_file.setdefault(k, [0, 0])
            if find_phrase(words, own):
                c[0] += 1
                if second and not any(find_phrase(words, o) for o in others):
                    print(f"{f}:{ln}: 2nd-language file uses '{r['term']}', glossary pairs it with "
                          f"'{', '.join(r['other-language'])}' | {ctx(text)}")
            for o, raw in zip(others, r["other-language"]):
                if find_phrase(words, o):
                    c[1] += 1
                    if not second:
                        print(f"{f}:{ln}: 1st-language file uses '{raw}' (pair of '{r['term']}') | {ctx(text)}")
    # paired files: foo.md vs foo.<lang>.md — compare per-term counts
    firsts = {f for f, _ in per_file if not is_second(f, opts)}
    for f2 in sorted({f for f, _ in per_file if is_second(f, opts)}):
        base = re.sub(r"\.[a-z]{2}(?:-[a-z]{2,4})?(\.[^.]+)$", r"\1", f2, flags=re.I)
        if base == f2 or base not in firsts:
            continue
        for r in rows:
            a = per_file.get((base, r["term"]), [0, 0])[0]
            b = sum(per_file.get((f2, r["term"]), [0, 0]))
            if a != b:
                print(f"{f2}: pair of {base}: '{r['term']}' {a} line(s) in source, {b} in translation")
    return 0


def main(argv):
    if not argv or argv[0] in ("-h", "--help") or "--help" in argv or "-h" in argv:
        print(__doc__)
        return 0
    cmd, rest = argv[0], argv[1:]
    if cmd == "split":
        for t in rest:
            print(f"{t}: {' '.join(split_identifier(t))}")
        return 0
    if not rest:
        raise SystemExit(f"{cmd}: GLOSSARY is required")
    gpath = rest[0]
    opts = {"diff": None, "paths": [], "second": [], "exclude": [], "coin_glob": [], "term": [], "word": [],
            "glossary_abs": os.path.abspath(gpath), "limit": 0, "head": ""}
    key, i = None, 1
    flags = {"--paths": "paths", "--second-lang": "second", "--exclude": "exclude", "--coin-glob": "coin_glob",
             "--term": "term", "--word": "word"}
    while i < len(rest):
        a = rest[i]
        if a == "--diff":
            opts["diff"] = ""
            if i + 1 < len(rest) and not rest[i + 1].startswith("--"):
                opts["diff"] = rest[i + 1]
                i += 1
            key = None
        elif a == "--head" and i + 1 < len(rest):
            opts["head"] = rest[i + 1]
            i += 1
            key = None
        elif a == "--limit" and i + 1 < len(rest):
            opts["limit"] = int(rest[i + 1])
            i += 1
            key = None
        elif a in flags:
            key = flags[a]
        elif key:
            opts[key].append(a)
            if key not in ("paths",):
                key = None
        else:
            raise SystemExit(f"unexpected argument {a!r}")
        i += 1
    rows = load_glossary(gpath)
    if cmd == "parse":
        for r in rows:
            src = re.split(r"[#:]", r["source"])[0] if r["source"] else ""
            if src and not os.path.exists(src):
                print(f"# warning: row '{r['term']}' (line {r['line']}): source {src} does not exist here",
                      file=sys.stderr)
        print(json.dumps(rows, ensure_ascii=False, indent=1))
        return 0
    fn = {"retired": cmd_retired, "coined": cmd_coined, "uses": cmd_uses, "pairs": cmd_pairs}.get(cmd)
    if not fn:
        raise SystemExit(f"unknown command {cmd!r}")
    return fn(rows, opts)


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
