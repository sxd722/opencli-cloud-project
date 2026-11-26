"""Offline comparison against the frozen 0.1 scorer. Never reads from a model or executes a plan."""
import argparse
import json
import re
from collections import Counter, defaultdict
from pathlib import Path

from language import BIND, CASES, NAME, TOOLS, Ref, parse_flow, reject_constant, score, unique


def normalize(fmt, raw, tools):
    """Uses only the original reply and disclosed contracts, never the case ID or answer key."""
    if not isinstance(raw, str) or len(raw) > 32000:
        return raw, []
    changes = []
    if fmt == "ssa":
        block = re.fullmatch(r"\x60\x60\x60(?:json)?[ \t]*\r?\n(.*?)\r?\n\x60\x60\x60", raw.strip(), re.S)
        if block and not re.search(r"(?m)^[ \t]*\x60\x60\x60", block[1]):
            raw = block[1]
            changes.append("single-json-fence")
        obj = json.loads(raw, object_pairs_hook=unique, parse_constant=reject_constant)
        seen = {}
        if not isinstance(obj, dict) or not isinstance(obj.get("steps"), list):
            return raw, changes
        for s in obj["steps"]:
            if not isinstance(s, dict):
                return raw, changes
            tool, alias = s.get("tool"), s.get("as")
            if not isinstance(alias, str) or alias in seen or tool not in tools:
                return raw, changes
            args = s.get("args")
            v = args.get("location") if isinstance(args, dict) else None
            if (tool in ("wttr.current", "wttr.forecast") and isinstance(v, dict)
                    and set(v) == {"project", "of"} and v["project"] in ("origin", "destination")
                    and isinstance(v["of"], str) and re.fullmatch(r"\$" + NAME, v["of"])
                    and seen.get(v["of"][1:]) == "12306.trains"):
                v["of"] = v["of"][1:]
                changes.append("projection-alias-sigil")
            seen[alias] = tool
        return (json.dumps(obj, ensure_ascii=False) if "projection-alias-sigil" in changes else raw), changes
    if fmt == "flow":
        steps = parse_flow(raw)
        if not isinstance(steps, list):
            return raw, []
        lines = [s for s in raw.splitlines() if s.strip()]
        seen = {}
        for i, (alias, target, args) in enumerate(steps):
            if target not in tools or alias in seen:
                return raw, []
            if len(args) > 1 and isinstance(args[0], Ref) and not args[0].project and all(a == args[0] for a in args):
                parent = seen.get(args[0].alias)
                mapping = BIND.get(f"{parent}>{target}", {})
                slots = TOOLS[target]["args"]
                if set(mapping) == set(slots) and len(slots) == len(args):
                    lines[i] = f"{alias} = {target}({args[0].alias})"
                    changes.append("repeated-whole-entity")
            seen[alias] = target
        if changes:
            return "\n".join(lines), changes
    return raw, changes


def replay(case, row):
    fmt, raw = row["format"], row.get("raw")
    original = score(case, fmt, raw)
    outcome = dict(strict=original["exact"], assisted=original["exact"], rules=[])
    if row.get("finish") == "length" or not row.get("received", True):
        return dict(strict=False, assisted=False, rules=[])
    if original["compiled"]:
        return outcome
    try:
        normalized, changes = normalize(fmt, raw, case["tools"])
    except (TypeError, ValueError, RecursionError):
        return outcome
    if changes:
        candidate = score(case, fmt, normalized)
        outcome.update(assisted=candidate["exact"], rules=changes, recompiled=candidate["compiled"])
    return outcome


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("results", type=Path, help="Mac benchmark main/results.jsonl")
    opts = parser.parse_args()
    cases = {c["id"]: c for c in CASES}
    counts = defaultdict(Counter)
    for line in opts.results.read_text(encoding="utf-8-sig").splitlines():
        if not line.strip():
            continue
        row = json.loads(line)
        case = cases[row["id"]]
        outcome = replay(case, row)
        c = counts[case["tier"], row["format"]]
        c["n"] += 1
        for k in ("strict", "assisted"):
            c[k] += int(outcome[k])
        if outcome["rules"]:
            print(row["id"], row["format"], row.get("repeat"), outcome)
    for group, c in sorted(counts.items()):
        print(*group, f"strict={c['strict']}/{c['n']} assisted={c['assisted']}/{c['n']}")
