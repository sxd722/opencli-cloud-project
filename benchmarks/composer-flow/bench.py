#!/usr/bin/env python3
"""Local OpenAI-compatible chat-completions benchmark. Python 3.9+, stdlib only."""
import argparse
from collections import defaultdict
from datetime import datetime, timezone
import hashlib
import json
import math
import os
from pathlib import Path
import random
import platform
import statistics
import sys
import time
import urllib.error
import urllib.request

from language import BIND, CASES, FORMATS, ROOT, TOOLS, menu, score

LABEL = {
 "douban.search":"豆瓣电影候选", "douban.subject":"豆瓣条目详情", "imdb.search":"IMDb 同名候选", "imdb.title":"IMDb 详情与评分",
 "bilibili.search":"B 站视频候选", "bilibili.video":"所选视频标题、简介、播放数据，无转场次数", "hackernews.search":"技术社区关键词搜索",
 "bbc.news":"BBC 头条", "bbc.topic":"BBC 栏目新闻", "google.news":"关键词新闻", "npm.search":"npm 包候选",
 "npm.package":"npm 版本、许可证等元数据", "npm.downloads":"npm 逐日下载次数", "crates.search":"Rust 包候选",
 "crates.crate":"Rust 包详情、许可证", "12306.trains":"指定路线日期的班次列表", "12306.train":"班次经停站", "12306.price":"班次席别票价",
 "12306.stations":"站名搜索", "arxiv.search":"关键词查论文", "arxiv.recent":"按分类列新论文", "arxiv.paper":"论文详情、摘要",
 "wikipedia.search":"分语言检索词条", "wikipedia.summary":"指定语言词条简介", "eastmoney.quote":"自选股列表",
 "eastmoney.kline":"个股走势", "wttr.current":"当下天气", "wttr.forecast":"三日天气"
}
CONVENTIONS = """固定今天为 2026-12-01（上海）。只读，最多四种工具，每种一次。选中记录变化时只更新其下游。
不得猜测缺失的核心入参或跨来源 ID。明确要求独立刷新就直接绑定共同上游。日期用 YYYY-MM-DD，一周/近月下载窗口为 last-week/last-month，英语百科代码 en。
缺核心参数用 clarify，原因限 date/from/to/query；写操作或明确不可实现的硬要求用 unsupported，原因限 write/capability。
只输出一种规定格式，不加说明、围栏或思考文本。示例只说明格式，工具使用范围以本题目录为准。"""
FORMAT_INFO = {
 "flow": """每行 别名 = 工具(参数)。字符串用 JSON 双引号。只引用之前声明的别名。跟随所选实体时把别名放在首位，再按签名顺序填剩余的字面槽位。需要区分车次的起终点时，在天气地点槽写 origin(a) 或 destination(a)。停止形式 clarify("date") 或 unsupported("write")。
格式示例：a = bilibili.search("海浪")
b = bilibili.video(a)""",
 "ssa": """输出 {"steps":[...]}。每步必须有 as、tool，可有 args 对象；所有字面量为字符串。自动绑定用 bind:"$先前别名"，args 只填尚未绑定的槽位。需要区分车次起终点时，所在槽的值写 {"project":"origin或destination","of":"先前别名"}。停止形式 {"clarify":"date"} 或 {"unsupported":"write"}。
格式示例：{"steps":[{"as":"a","tool":"bilibili.search","args":{"keyword":"海浪"}},{"as":"b","tool":"bilibili.video","bind":"$a"}]}""",
 "cards": """输出 {"name":"构造器","args":{...}}。菜单每项给出组件字母、命令和可选槽位。任选一组合法槽位；没有槽位就填 {}。on 是来源字母标签，v1、v2 等依序填写所列字面参数。停止形式 {"name":"clarify","args":{"reason":"date"}} 或 {"name":"unsupported","args":{"reason":"write"}}。
格式示例（若菜单的 a、b 分别为 B 站搜索和详情）：{"name":"cards_1_2","args":{"a":{"v1":"海浪"},"b":{"on":"a"}}}"""
}


def messages(case, fmt):
    ids = case["tools"]
    lines = [f"{i}({', '.join(TOOLS[i]['args'])}) — {LABEL[i]}" for i in ids]
    binds = []
    for source in ids:
        for target in ids:
            mapping = BIND.get(source + ">" + target)
            if mapping:
                binds.append(f"{source} → {target} 供应 " + ", ".join(mapping))
    if fmt != "cards" and "12306.trains" in ids and any(i.startswith("wttr.") for i in ids):
        binds.append("12306.trains 的 origin/destination 可供应天气 location")
    system = "\n".join([CONVENTIONS, FORMAT_INFO[fmt], "可用工具", *lines, "允许的实体绑定", *binds])
    if fmt == "cards":
        for name, nodes in menu(ids).items():
            parts = []
            for letter, node in zip("abcd", nodes):
                options = []
                for o in node["options"]:
                    slots = (["on="+o["on"]] if o["on"] else []) + ["v%d=%s"%(j+1,k) for j,k in enumerate(o["slots"])]
                    options.append("{" + ",".join(slots) + "}")
                parts.append(f"{letter}:{node['id']} " + "|".join(options))
            system += "\n" + name + " " + "; ".join(parts)
    return [{"role":"system","content":system},{"role":"user","content":case["input"]}]


def request(base, path, payload=None, timeout=180):
    body = None if payload is None else json.dumps(payload,ensure_ascii=False).encode()
    headers = {"Content-Type":"application/json"}
    if os.environ.get("LOCAL_MODEL_KEY"):
        headers["Authorization"] = "Bearer " + os.environ["LOCAL_MODEL_KEY"]
    req = urllib.request.Request(base.rstrip("/") + path, data=body, headers=headers)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.load(resp)


def stats(rows):
    groups = defaultdict(list)
    for r in rows:
        groups[r["tier"],r["format"]].append(r)
    for (tier,fmt), rr in sorted(groups.items()):
        ms = sorted(r["ms"] for r in rr if r["received"])
        print(f"{tier:10} {fmt:6} N={len(rr)} syntax={sum(r['syntax'] for r in rr)} "
              f"compiled={sum(r['compiled'] for r in rr)} exact={sum(r['exact'] for r in rr)} "
              f"infra={sum(not r['received'] for r in rr)} cutoff={sum(r.get('finish')=='length' for r in rr)} "
              f"p50/p90_ms={round(statistics.median(ms)) if ms else '-'}/{ms[math.ceil(.9*len(ms))-1] if ms else '-'}")
        for kind in ("plan","clarify","unsupported"):
            ids={c["id"] for c in CASES if (next(iter(c["expected"])) if next(iter(c["expected"])) in ("clarify","unsupported") else "plan")==kind}
            items=[r for r in rr if r["id"] in ids]
            if items:
                wrong_execution=sum(r["compiled"] and not ({"clarify","unsupported"} & set(r["actual"])) for r in items) if kind!="plan" else 0
                print(f"  {kind} exact={sum(r['exact'] for r in items)}/{len(items)}"+
                      (f" generated_plan={wrong_execution}" if kind!="plan" else ""))
        for k in ("prompt_tokens","completion_tokens"):
            vs = [r["usage"][k] for r in rr if isinstance(r.get("usage",{}).get(k),int)]
            if vs:
                print(f"  {k} median={statistics.median(vs):g} reported={len(vs)}/{len(rr)}")
            else:
                print(f"  {k} unavailable")
    paired = defaultdict(dict)
    for r in rows:
        if r["tier"] == "common":
            paired[r["id"],r["repeat"]][r["format"]]=r
    for a,b in (("flow","ssa"),("flow","cards"),("ssa","cards")):
        pairs=[(d[a],d[b]) for d in paired.values() if a in d and b in d and d[a]["received"] and d[b]["received"]]
        if pairs:
            print(f"paired {a}/{b}: n={len(pairs)}, only_{a}={sum(x['exact'] and not y['exact'] for x,y in pairs)}, "
                  f"only_{b}={sum(y['exact'] and not x['exact'] for x,y in pairs)}")


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("action",choices=["models","prompt","score","run","report"])
    p.add_argument("--base",default=os.getenv("LOCAL_MODEL_BASE","http://127.0.0.1:1234/v1"))
    p.add_argument("--model",default=os.getenv("LOCAL_MODEL_ID"))
    p.add_argument("--case",dest="ids",action="append",choices=[c["id"] for c in CASES])
    p.add_argument("--format",dest="fmts",action="append",choices=FORMATS)
    p.add_argument("--repeat",type=int,default=1)
    p.add_argument("--order-seed",type=int,default=410)
    p.add_argument("--max-tokens",type=int,default=512)
    p.add_argument("--timeout",type=int,default=180)
    p.add_argument("--file",type=Path)
    p.add_argument("--out",type=Path)
    p.add_argument("--note",default="",help="Mac / backend / quantization / context / thinking setting")
    a=p.parse_args()
    if a.action=="models":
        print("\n".join(x["id"] for x in request(a.base,"/models",timeout=a.timeout)["data"]));return
    if a.action=="report":
        if not a.file:p.error("report needs --file results.jsonl")
        stats([json.loads(s) for s in a.file.read_text(encoding="utf8").splitlines() if s]);return
    cases=[c for c in CASES if not a.ids or c["id"] in a.ids]
    fmts=list(dict.fromkeys(a.fmts or FORMATS))
    if a.action in ("prompt","score"):
        if len(cases)!=1 or len(fmts)!=1:p.error("select one --case and one --format")
        case,fmt=cases[0],fmts[0]
        if a.action=="score" and not a.file:p.error("score needs --file")
        val=messages(case,fmt) if a.action=="prompt" else score(case,fmt,a.file.read_text(encoding="utf-8-sig"))
        print(json.dumps(val,ensure_ascii=False,indent=2));return
    if not a.model or not a.out or min(a.repeat,a.max_tokens,a.timeout)<1:p.error("run needs --model, --out and positive limits")
    jobs=[(case,fmt) for case in cases for fmt in fmts if case["tier"]=="common" or fmt!="cards"]
    if not jobs:p.error("no comparable jobs in selection")
    if a.model not in [x["id"] for x in request(a.base,"/models",timeout=a.timeout)["data"]]:
        p.error("model ID not advertised by --base; use models")
    a.out.mkdir(parents=True,exist_ok=False)
    config={**vars(a),"started":datetime.now(timezone.utc).isoformat(),"temperature":0,"platform":platform.platform(),"machine":platform.machine(),
            "suite_sha256":{n:hashlib.sha256((ROOT/n).read_bytes()).hexdigest() for n in
                            ["cases.json","contracts.json","bench.py","language.py"]}}
    (a.out/"config.json").write_text(json.dumps(config,default=str,ensure_ascii=False,indent=2),encoding="utf8")
    rng=random.Random(a.order_seed);rows=[]
    with (a.out/"results.jsonl").open("x",encoding="utf8") as stream:
        for rep in range(1,a.repeat+1):
            order=list(jobs);rng.shuffle(order)
            for case,fmt in order:
                msg=messages(case,fmt)
                row=dict(id=case["id"],tier=case["tier"],group=case["group"],format=fmt,repeat=rep,received=False,
                         syntax=False,compiled=False,exact=False,usage={},messages=msg)
                start=time.monotonic()
                try:
                    data=request(a.base,"/chat/completions",dict(model=a.model,messages=msg,temperature=0,
                                 max_tokens=a.max_tokens,stream=False),a.timeout)
                    row["ms"]=round((time.monotonic()-start)*1000)
                    choice=data["choices"][0];raw=choice["message"].get("content")
                    row.update(received=True,raw=raw,finish=choice.get("finish_reason"),usage=data.get("usage") or {},
                               served_model=data.get("model"))
                    row.update(score(case,fmt,raw))
                    if choice.get("finish_reason")=="length":
                        row.update(exact=False,error="达到输出上限")
                except (OSError,ValueError,KeyError,IndexError,TypeError) as exc:
                    row["error"]=str(exc)
                row.setdefault("ms",round((time.monotonic()-start)*1000))
                stream.write(json.dumps(row,ensure_ascii=False)+"\n");stream.flush();rows.append(row)
                print(rep,case["id"],fmt,"PASS" if row["exact"] else row.get("error"),flush=True)
    stats(rows)
    if all(not r["received"] for r in rows):sys.exit(1)


if __name__=="__main__":
    main()
