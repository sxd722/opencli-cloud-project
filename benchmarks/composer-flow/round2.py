"""Paired Mac round 2. All scoring and normalization are offline."""
import argparse
from collections import Counter, defaultdict
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import platform
import random
from statistics import median
import time

from bench import messages, request
from language import BIND, CASES, ROOT, TOOLS, score
from replay_host import replay

OLD = {c["id"]: c for c in CASES}
ANCHORS = ["rail", "rail-date", "clarify-from", "no-cross"]
HOLDOUT = json.loads((ROOT / "round2_cases.json").read_text(encoding="utf-8-sig"))
ARMS = ("flow-old", "flow-bound", "cards")
BASE = "http://127.0.0.1:8096/v1"
MODEL = "Qwen3.8-27B-4bit"


def prompts(case, arm):
    msg = messages(case, "cards" if arm == "cards" else "flow")
    if arm == "flow-bound":
        text = msg[0]["content"]
        for source in case["tools"]:
            for target in case["tools"]:
                binding = BIND.get(source + ">" + target)
                if binding:
                    old = f"{source} → {target} 供应 " + ", ".join(binding)
                    args = ["所选的 " + source + " 记录"] + [k for k in TOOLS[target]["args"] if k not in binding]
                    new = f"跟随选中记录时调用 {target}({', '.join(args)})；整条记录只传一个别名。"
                    if old not in text:
                        raise ValueError("Frozen binding description missing: " + old)
                    text = text.replace(old, new)
        msg[0]["content"] = text
    return msg


def jobs():
    items = [("anchor", OLD[k]) for k in ANCHORS]
    items += [("new-common" if c["tier"] == "common" else "new-projection", c) for c in HOLDOUT]
    return [(group,c,arm) for group,c in items for arm in ARMS if group!="new-projection" or arm!="cards"]


def graded(case, row):
    row.update(score(case,row["format"],row.get("raw")))
    result = replay(case,row)
    row["exact"] = result["strict"]
    row["assisted"] = result["assisted"]
    row["rules"] = result["rules"]
    row["repair_compiled_wrong"] = result.get("recompiled",False) and not result["assisted"]
    return row


def summary(rows):
    groups = defaultdict(list)
    pairs = defaultdict(dict)
    for r in rows:
        groups[r["group"],r["arm"]].append(r)
        pairs[r["group"],r["id"],r["repeat"]][r["arm"]]=r
    out = ["| Set | Arm | N | Strict | Assisted | Repaired but wrong | Unwanted plan (strict) | Infra | P50 ms | Median input/output tokens |",
           "|---|---|---:|---:|---:|---:|---:|---:|---:|---|"]
    all_cases = {**OLD, **{c["id"]:c for c in HOLDOUT}}
    for (group,arm),rs in sorted(groups.items()):
        valid=[r for r in rs if r["received"]]
        def med(xs):
            return str(median(xs)) if xs else "–"
        tokens = [med([r["usage"][k] for r in valid if isinstance(r["usage"].get(k),int)]) for k in ("prompt_tokens","completion_tokens")]
        unwanted=sum(bool({"clarify","unsupported"} & all_cases[r["id"]]["expected"].keys()) and
                     r.get("compiled",False) and not ({"clarify","unsupported"} & r["actual"].keys()) for r in rs)
        columns=[group,arm,len(rs),sum(r["exact"] for r in rs),sum(r["assisted"] for r in rs),
                 sum(r["repair_compiled_wrong"] for r in rs),unwanted,len(rs)-len(valid),med([r["ms"] for r in valid]),"/".join(tokens)]
        out.append("| "+" | ".join(map(str,columns))+" |")
    for group in sorted({g for g, arm in groups}):
        for a,b in (("flow-old","flow-bound"),("cards","flow-bound")):
            p=[v for (g,_,_),v in pairs.items() if g==group and a in v and b in v and v[a]["received"] and v[b]["received"]]
            if p:
                wins=sum(v[a]["exact"] and not v[b]["exact"] for v in p)
                losses=sum(v[b]["exact"] and not v[a]["exact"] for v in p)
                out.append(f"\n{group}, {a} / {b} strict wins {wins} / {losses}, ties {len(p)-wins-losses} (paired attempts).")
    return "\n".join(out)+"\n"


def run_one(case,arm,group,rep,args):
    msg=prompts(case,arm)
    row=dict(id=case["id"],group=group,arm=arm,format="cards" if arm=="cards" else "flow",repeat=rep,
             messages=msg,received=False,exact=False,assisted=False,repair_compiled_wrong=False,usage={})
    t=time.monotonic()
    try:
        data=request(args.base,"/chat/completions",
                     {"model":args.model,"messages":msg,"temperature":0,"stream":False,"max_tokens":512,
                      "chat_template_kwargs":{"enable_thinking":False}})
        row["ms"]=round((time.monotonic()-t)*1000)
        choice=data["choices"][0]
        if data.get("model") and data["model"]!=args.model:
            raise ValueError("Unexpected served model: "+str(data["model"]))
        row.update(received=True,raw=choice["message"].get("content"),finish=choice.get("finish_reason"),
                   usage=data.get("usage") or {},served_model=data.get("model"),
                   returned_reasoning=bool(choice["message"].get("reasoning_content")))
        graded(case,row)
    except (OSError,ValueError,KeyError,IndexError,TypeError) as e:
        row["error"]=str(e)
    return row


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("action",choices=["check","replay","run","smoke"])
    p.add_argument("--file",type=Path)
    p.add_argument("--out",type=Path)
    p.add_argument("--base",default=BASE)
    p.add_argument("--model",default=MODEL)
    p.add_argument("--repeat",type=int,default=3)
    a=p.parse_args()
    if a.action=="check":
        assert len(jobs())==40
        for c in HOLDOUT:
            assert score(c,"flow",c["reference_flow"])["exact"],c["id"]
        for _,c,arm in jobs():
            m=prompts(c,arm)
            assert m[1]["content"]==c["input"]
        assert prompts(OLD["rail"],"flow-old")==messages(OLD["rail"],"flow")
        assert "12306.price(所选的 12306.trains 记录)" in prompts(OLD["rail"],"flow-bound")[0]["content"]
        refs=json.loads((ROOT/"references.json").read_text(encoding="utf8"))
        case=OLD["rail"]
        raw=refs["rail"]["flow"]
        for expression,ok in (("t,t,t,t",True),("t,t",False),("t,t,t,q",False),('t,t,t,"t"',False)):
            row={"format":"flow","raw":raw.replace("12306.price(t)","12306.price("+expression+")")}
            result=replay(case,row)
            assert not result["strict"] and result["assisted"]==ok
        projection=refs["origin"]["ssa"].replace('"of":"t"','"of":"$t"')
        row={"format":"ssa","raw":"```json\n"+projection+"\n```"}
        assert replay(OLD["origin"],row)["assisted"] and not replay(OLD["destination"],row)["assisted"]
        wrong=refs["fanout"]["flow"].replace("downloads(p,","downloads(m,")
        assert not replay(OLD["fanout"],{"format":"flow","raw":wrong})["assisted"]
        print("10 held-out references compiled; 40 paired jobs/round; host repair checks passed.")
        return
    if not a.out:p.error("--out must be a fresh output directory")
    if a.action=="replay":
        if not a.file:p.error("replay needs --file pointing to the original Mac main/results.jsonl")
        rows=[]
        for line in a.file.read_text(encoding="utf-8-sig").splitlines():
            if not line.strip():continue
            raw=json.loads(line);c=OLD[raw["id"]]
            r=graded(c,raw.copy())
            if raw["exact"]!=r["exact"]:
                raise ValueError("Frozen strict score mismatch for "+r["id"])
            r.update(group=c["tier"],arm=r["format"])
            rows.append(r)
        expected=Counter((c["id"],fmt,rep) for c in CASES for fmt in ("flow","ssa","cards")
                         if fmt!="cards" or c["tier"]=="common" for rep in (1,2,3))
        if Counter((r["id"],r["format"],r["repeat"]) for r in rows)!=expected:
            p.error("expected the full original 192 distinct attempts")
        a.out.mkdir(parents=True,exist_ok=False)
        (a.out/"replay.jsonl").write_text("".join(json.dumps(r,ensure_ascii=False)+"\n" for r in rows),encoding="utf8")
    else:
        if a.repeat<1:p.error("repeat must be positive")
        if a.model not in [x["id"] for x in request(a.base,"/models")["data"]]:p.error("Model ID unavailable")
        a.out.mkdir(parents=True,exist_ok=False)
        files=["round2.py","round2_cases.json","bench.py","language.py","replay_host.py","cases.json","contracts.json"]
        cfg=dict(model=a.model,base=a.base,started=datetime.now(timezone.utc).isoformat(),platform=platform.platform(),
                 repeat=a.repeat if a.action=="run" else 1,order_seed=410,temperature=0,max_tokens=512,enable_thinking=False,
                 sha256={f:hashlib.sha256((ROOT/f).read_bytes()).hexdigest() for f in files})
        (a.out/"config.json").write_text(json.dumps(cfg,indent=2),encoding="utf8")
        rng=random.Random(410);rows=[]
        with (a.out/"results.jsonl").open("x",encoding="utf8") as fp:
            for rep in range(1,cfg["repeat"]+1):
                order=jobs() if a.action=="run" else [("smoke",OLD["film"],arm) for arm in ARMS]
                rng.shuffle(order)
                for group,c,arm in order:
                    r=run_one(c,arm,group,rep,a)
                    fp.write(json.dumps(r,ensure_ascii=False)+"\n");fp.flush();rows.append(r)
                    print(rep,c["id"],arm,r["exact"],r["assisted"],r.get("error",""),flush=True)
                    if a.action=="smoke" and (not r["received"] or r["returned_reasoning"]):
                        raise SystemExit("Check the local backend / thinking settings before the formal run")
    report=summary(rows)
    (a.out/"summary.md").write_text(report,encoding="utf8")
    print(report)
    if any(not r["received"] for r in rows):raise SystemExit("Incomplete responses; see results")

if __name__=="__main__":
    main()
