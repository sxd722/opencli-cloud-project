"""Composer Flow 0.1 benchmark frontend. All compilation is local and read-only."""
import datetime
import json
import re
from dataclasses import dataclass
from pathlib import Path

ROOT = Path(__file__).resolve().parent
CONTRACT = json.loads((ROOT / "contracts.json").read_text(encoding="utf-8-sig"))
CASES = json.loads((ROOT / "cases.json").read_text(encoding="utf-8-sig"))
TOOLS = CONTRACT["commands"]
BIND = CONTRACT["bind"]
FORMATS = ("flow", "ssa", "cards")
NAME = r"[A-Za-z_][A-Za-z0-9_]*"
TOOL = r"[a-z0-9][a-z0-9-]*\.[a-z][a-z0-9-]*"
HEAD = re.compile(rf"({NAME})\s*=\s*({TOOL})\s*\(")
REASONS = {"clarify": {"date", "from", "to", "query"}, "unsupported": {"write", "capability"}}


def check(ok, message):
    if not ok:
        raise ValueError(message)


def reject_constant(text):
    raise ValueError("非法 JSON 常量 " + text)


def unique(items):
    out = {}
    for k, v in items:
        check(k not in out, "重复 JSON 键 " + k)
        out[k] = v
    return out


def stop(kind, reason):
    check(isinstance(reason, str) and reason in REASONS[kind], "未知停止原因")
    return {kind: reason}


@dataclass(frozen=True)
class Ref:
    alias: str
    project: str = ""


def parse_flow(text):
    lines = [s.strip() for s in text.strip().splitlines() if s.strip()]
    if len(lines) == 1:
        m = re.fullmatch(r'(clarify|unsupported)\s*\(\s*("(?:\\.|[^"\\])*")\s*\)', lines[0])
        if m:
            return {m[1]: json.loads(m[2])}
    check(lines, "缺少声明")
    steps = []
    decoder = json.JSONDecoder()
    for line in lines:
        m = HEAD.match(line)
        check(m and line.endswith(")"), "需要逐行赋值声明")
        body = line[m.end():-1].strip()
        args = []
        while body:
            if body.startswith('"'):
                val, end = decoder.raw_decode(body)
            else:
                proj = re.match(rf"(origin|destination)\s*\(\s*({NAME})\s*\)", body)
                alias = re.match(NAME, body)
                check(proj or alias, "需要字符串或别名")
                val = Ref(proj[2], proj[1]) if proj else Ref(alias[0])
                end = (proj or alias).end()
            args.append(val)
            body = body[end:].strip()
            if body:
                check(body.startswith(",") and body[1:].strip(), "参数分隔符无效")
                body = body[1:].strip()
        steps.append((m[1], m[2], args))
    return steps


def literal(v, slot):
    check(isinstance(v, str) and v.strip() and len(v) <= 160 and not v.lstrip().startswith("-")
          and not re.search(r"[\x00-\x1f]", v), "非法字面值 " + slot)
    v = v.strip()
    if slot == "date":
        check(re.fullmatch(r"\d{4}-\d{2}-\d{2}", v), "日期格式无效")
        datetime.date.fromisoformat(v)
    if slot == "period":
        check(v in ("last-week", "last-month"), "非法时间窗")
    return v


def fields(source, target):
    mapping = BIND.get(source + ">" + target)
    check(mapping, "未披露的实体连接 " + source + " → " + target)
    return {k: {"from": v} for k, v in mapping.items()}


def project(which, source, target, slot):
    check(which in ("origin", "destination") and source == "12306.trains"
          and target in ("wttr.current", "wttr.forecast") and slot == "location", "投影不适用于该输入")
    return {"from": source + (".from" if which == "origin" else ".to")}


def compile_steps(parsed, ids, fmt):
    if fmt == "ssa":
        check(isinstance(parsed, dict) and set(parsed) == {"steps"}, "SSA 需要 steps")
        parsed = parsed["steps"]
    check(isinstance(parsed, list) and 1 <= len(parsed) <= 4, "需要 1–4 个节点")
    aliases, graph = {}, {}
    for step in parsed:
        if fmt == "flow":
            alias, tool, args = step
            bind = args[0].alias if args and isinstance(args[0], Ref) and not args[0].project else None
        else:
            check(isinstance(step, dict) and {"as", "tool"} <= set(step) <= {"as", "tool", "bind", "args"}, "步骤键无效")
            alias, tool, args = step["as"], step["tool"], step.get("args", {})
            check(isinstance(args, dict), "args 应为对象")
            bind = None
            if "bind" in step:
                check(isinstance(step["bind"], str) and re.fullmatch(r"\$" + NAME, step["bind"]), "bind 需要 $别名")
                bind = step["bind"][1:]
        check(isinstance(alias, str) and re.fullmatch(NAME, alias) and alias not in aliases, "重名或无效别名")
        check(isinstance(tool, str) and tool in ids and tool not in graph, "工具未披露或重复")
        row = {}
        if bind is not None:
            check(bind in aliases, "引用尚未声明的实体")
            row.update(fields(aliases[bind], tool))
        slots = [k for k in TOOLS[tool]["args"] if k not in row]
        if fmt == "flow":
            values = args[1:] if bind is not None else args
            check(len(values) == len(slots), "字面槽位数量错误")
            args = dict(zip(slots, values))
        check(set(args) == set(slots), "参数缺失、额外参数或重复绑定")
        for slot, v in args.items():
            if fmt == "ssa" and isinstance(v, dict):
                check(set(v) == {"project", "of"} and isinstance(v["of"], str), "投影格式错误")
                v = Ref(v["of"], v["project"])
            if isinstance(v, Ref):
                check(v.alias in aliases, "前向或缺失引用")
                row[slot] = project(v.project, aliases[v.alias], tool, slot)
            else:
                row[slot] = literal(v, slot)
        aliases[alias] = tool
        graph[tool] = row
    return graph


def menu(ids):
    return CONTRACT["menus"]["|".join(ids)]


def compile_cards(parsed, ids):
    check(isinstance(parsed, dict) and set(parsed) == {"name", "args"}, "需要 name 和 args")
    name, args = parsed["name"], parsed["args"]
    check(isinstance(name, str) and isinstance(args, dict), "函数调用格式无效")
    if name in REASONS:
        check(set(args) == {"reason"}, "需要 reason")
        return stop(name, args["reason"])
    nodes = menu(ids).get(name)
    check(nodes and set(args) == set("abcd"[:len(nodes)]), "构造器或节点集合错误")
    graph = {}
    for key, node in zip("abcd", nodes):
        v = args[key]
        check(isinstance(v, dict), "节点应为对象")
        for option in node["options"]:
            keys = ["v" + str(i+1) for i in range(len(option["slots"]))]
            required = set(keys + (["on"] if option["on"] else []))
            if set(v) == required and v.get("on", "") == option["on"]:
                row = {k: {"from": f} for k, f in option["links"].items()}
                row.update({slot: literal(v[k], slot) for k, slot in zip(keys, option["slots"])})
                graph[node["id"]] = row
                break
        else:
            raise ValueError("组件连接或槽位无效")
    return graph


def score(case, fmt, raw):
    result = {"syntax": False, "compiled": False, "exact": False}
    try:
        check(isinstance(raw, str) and len(raw) <= 32000, "输出为空或过长")
        parsed = parse_flow(raw) if fmt == "flow" else json.loads(raw, object_pairs_hook=unique, parse_constant=reject_constant)
        result["syntax"] = True
        if fmt == "cards":
            graph = compile_cards(parsed, case["tools"])
        elif isinstance(parsed, dict) and len(parsed) == 1 and next(iter(parsed)) in REASONS:
            graph = stop(*next(iter(parsed.items())))
        else:
            graph = compile_steps(parsed, case["tools"], fmt)
        result.update(compiled=True, exact=graph == case["expected"], actual=graph)
        if not result["exact"]:
            result["error"] = "与预期动作、字面值或逐端口连接不同"
    except (ValueError, TypeError, RecursionError) as e:
        result["error"] = str(e)
    return result
