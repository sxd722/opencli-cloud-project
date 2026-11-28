"""Train and serve three candidate scorers over a frozen local MiniLM encoder."""
import re
import hashlib
import json
import math
import os
import random
import sys
from functools import lru_cache
from pathlib import Path

import numpy as np
import onnxruntime as ort
import torch
from tokenizers import Tokenizer
from torch import nn

ROOT = Path(__file__).resolve().parent
LOCAL = ROOT / "local"
ACTIONS = ["STOP", "clarify.date", "clarify.from", "clarify.to", "clarify.query", "unsupported.write", "unsupported.capability"]
REASONS = dict(zip(ACTIONS[1:], ["请补充日期。", "请补充出发地。", "请补充目的地。", "请补充查询对象。", "当前只支持读取。", "当前工具无法满足必要条件。"]))
DAY_WORDS = {"今天": 0, "明天": 1, "后天": 2}
ENUMS = {"period": {"上周": "last-week", "上个月": "last-month", "上月": "last-month"},
         "lang": {"中文": "zh", "英文": "en", "英语": "en"}}


def normalized(value, param, today):
    from datetime import date, timedelta
    if param == "date" and value in DAY_WORDS:
        return str(date.fromisoformat(today) + timedelta(days=DAY_WORDS[value]))
    if param == "date":
        match = re.fullmatch(r"(?:(\d{4})\s*年\s*)?(\d{1,2})\s*月\s*(\d{1,2})\s*[日号]?", value)
        if match:
            try:return str(date(int(match[1] or today[:4]),int(match[2]),int(match[3])))
            except ValueError:return value
    return ENUMS.get(param, {}).get(value, value)


class Encoder:
    def __init__(self, directory):
        self.tokenizer = Tokenizer.from_file(str(directory / "tokenizer.json"))
        self.tokenizer.enable_truncation(256)
        opts = ort.SessionOptions()
        opts.intra_op_num_threads = 3
        self.session = ort.InferenceSession(str(directory / "onnx/model_quantized.onnx"), opts,
                                            providers=["CPUExecutionProvider"])
        self.version = hashlib.sha256((directory / "tokenizer.json").read_bytes() +
                                      (directory / "onnx/model_quantized.onnx").read_bytes()).hexdigest()

    @lru_cache(8192)
    def encode(self, text):
        enc = self.tokenizer.encode(text)
        ids = np.array([enc.ids], dtype=np.int64)
        values = dict(input_ids=ids, attention_mask=np.ones_like(ids), token_type_ids=np.zeros_like(ids))
        hidden = self.session.run(None, {i.name: values[i.name] for i in self.session.get_inputs()})[0][0]
        v = torch.from_numpy(hidden.copy())
        # For span labels keep original Python Unicode offsets, never UTF-8 bytes.
        tokens = [(n, a, b) for n, (a, b) in enumerate(enc.offsets) if b > a]
        return nn.functional.normalize(v.mean(0), dim=0), nn.functional.normalize(v, dim=1), tokens


class Student(nn.Module):
    def __init__(self, contracts, encoder):
        super().__init__()
        self.catalog = {c["id"]: c for c in contracts}
        self.encoder = encoder
        dim = self.vec("工具").numel()
        self.heads = nn.ModuleDict({k: nn.Sequential(nn.Linear(dim * 3, 128), nn.ReLU(),
                                                    nn.Linear(128, width))
                                    for k, width in [("tools", 1), ("binding", 1), ("span", 2)]})

    def vec(self, text):
        return self.encoder.encode(text)[0]

    def toolvec(self, name):
        return self.vec(name + " " + self.catalog.get(name, {}).get("label",REASONS.get(name,"结束 当前需求已满足")))

    def run(self, row, gold=False, capture=None):
        text, hits = row["text"], row["hits"]
        graph = row.get("graph") or {"nodes": [], "links": []}
        q, tokens, offsets = self.encoder.encode(text)
        losses, margins, nodes, links, ranks = [], [], [], [], {}
        alternatives = {}

        def choose(head, xs, context, target=None, column=0, prior=None):
            if capture is not None and gold and target is not None:
                if len(xs) > 1:
                    capture(head, xs, q, context, target, column, prior)
                return target, []
            matrix = torch.stack(xs)
            features = torch.cat([matrix, matrix * q, matrix * context], dim=1)
            scores = self.heads[head](features)[:, column]
            if prior is not None:
                scores = scores + prior
            ranking = scores.argsort(descending=True).tolist()
            if len(xs) > 1:
                top = scores.detach()[ranking[:2]]
                margins.append(float(torch.sigmoid(top[0]-top[1])))
            if gold and target is not None:
                losses.append(-scores.log_softmax(0)[target])
                return target, ranking
            return ranking[0], ranking

        for step in range(5):
            selected = [n["id"] for n in nodes]
            options = [h for h in hits if h not in selected] if step < 4 else []
            options += ["STOP"] if selected else ACTIONS[1:]
            desired = (graph["nodes"][step]["id"] if step < len(graph["nodes"]) else
                       row["source"].replace('("', '.').replace('")', '') if row.get("status") in ("clarify","unsupported") else "STOP")
            if gold and desired not in options:
                raise ValueError("undisclosed tool or invalid stop")
            vectors = [self.toolvec(h) for h in options]
            # Learn a residual over the frozen encoder rather than losing its zero-shot ranking.
            prior = torch.stack(vectors).mv(q)*8
            j, order = choose("tools", vectors, self.toolvec(selected[-1]) if selected else q,
                              options.index(desired) if gold else None, prior=prior)
            name = options[j]
            if name in ACTIONS:
                return ({"status": name.split(".")[0] if name != "STOP" else "approved", "reason": REASONS.get(name,""), "decision": name, "graph": {"nodes": nodes, "links": links},
                         "confidence": min(margins, default=0), "rankings": ranks, "alternatives":alternatives}, losses)
            ranks[name] = [options[n] for n in order if options[n] not in ACTIONS]
            menu = list(row.get("menus",{}).get(name,[]))
            alternatives[name] = []
            desired_alts = row.get("slots",{}).get(name,[name])[1:]
            for pos in range(2):
                if not menu:break
                choices = menu + ["STOP"]
                target_alt = desired_alts[pos] if pos<len(desired_alts) else "STOP"
                j,_ = choose("tools",[self.toolvec(c) for c in choices],self.vec("候补来源 "+name),
                             choices.index(target_alt) if gold and target_alt in choices else None)
                if choices[j]=="STOP":break
                alternatives[name].append(menu.pop(j))
            spec = self.catalog[name]
            bind = [("独立取值", [])]
            for prev in selected:
                group = spec["bindings"].get(prev)
                if group:
                    bind.append((prev, group))
                if prev == "12306.trains" and name.startswith("wttr."):
                    for field, word in [("from", "出发地"), ("to", "目的地")]:
                        bind.append((word, [dict(from_=prev, field=field, to=name, param="location")]))
            bind = [(s, [{("from" if k=="from_" else k):v for k,v in e.items()} for e in edges]) for s,edges in bind]
            needed = [e for e in graph["links"] if e["to"] == name]
            target = next((i for i, (_, edges) in enumerate(bind) if edges == needed), None)
            if gold and target is None:
                raise ValueError("unrepresentable binding")
            j, _ = choose("binding", [self.vec(s) for s, _ in bind], self.toolvec(name), target)
            edges = bind[j][1]
            links.extend(edges)
            inputs = []
            for slot in spec["args"]:
                param = slot["name"]
                if any(e["param"] == param for e in edges):
                    continue
                expected = next((p["value"] for n in graph["nodes"] if n["id"]==name
                                 for p in n["inputs"] if p["param"]==param), None)
                context = self.vec(name+" "+param+" "+slot["type"])
                if not offsets:
                    raise ValueError("no token spans")
                target_span = None
                if gold:
                    phrases = [expected] + list(ENUMS.get(param, {})) + (list(DAY_WORDS) if param=="date" else [])
                    if param=="date":
                        phrases += [m.group() for m in re.finditer(r"(?:\d{4}\s*年\s*)?\d{1,2}\s*月\s*\d{1,2}\s*[日号]?",text)]
                    for phrase in filter(None, phrases):
                        start = text.find(phrase)
                        indexes = [i for i, (_, a, b) in enumerate(offsets) if start <= a < start+len(phrase) and b<=start+len(phrase)]
                        if start >= 0 and indexes and normalized(text[offsets[indexes[0]][1]:offsets[indexes[-1]][2]],param,row["today"]) == expected:
                            target_span = indexes[0], indexes[-1]
                            break
                    if target_span is None:
                        raise ValueError("ungrounded parameter")
                a, _ = choose("span", [tokens[i] for i, _, _ in offsets], context,
                              target_span[0] if gold else None)
                b, _ = choose("span", [tokens[i] for i, _, _ in offsets[a:]], context,
                              target_span[1]-a if gold else None, 1)
                literal = text[offsets[a][1]:offsets[a+b][2]]
                inputs.append(dict(param=param, value=normalized(literal,param,row["today"])))
            nodes.append(dict(id=name, inputs=inputs))


def key(graph):
    return (sorted((n["id"], sorted((x["param"], x["value"]) for x in n["inputs"])) for n in graph["nodes"]),
            sorted(tuple(sorted(e.items())) for e in graph["links"]))


def split(row):
    # Entire seed tool families, including paraphrases and linked pairs, stay together.
    value = int(hashlib.sha256("|".join(sorted(row["ids"])).encode()).hexdigest()[:8],16) % 100
    return "train" if value<70 else "dev" if value<80 else "test"


@torch.no_grad()
def evaluate(model, rows):
    result=[]
    for row in rows:
        out,_=model.run(row)
        correct = (out["status"]==row.get("status","approved") and key(out["graph"])==key(row.get("graph",{"nodes":[],"links":[]})))
        if row.get("status"):
            correct = correct and out["decision"] == row["source"].replace('("', '.').replace('")','')
        if out["status"]=="approved" and row["review"]["verdict"]!="full":
            correct=False
        result.append((out["confidence"],correct,out["status"]=="approved"))
    return result


def risk(rows,t):
    selected=[ok for confidence,ok,is_graph in rows if is_graph and confidence>=t]
    n=len(selected)
    if not n:return 0.,0.
    p=sum(selected)/n
    lower=(p+1.96**2/(2*n)-1.96*math.sqrt(p*(1-p)/n+1.96**2/(4*n*n)))/(1+1.96**2/n)
    return n/max(1,len(rows)),lower


def train(model, catalog_hash):
    raw = {r["index"]:r for r in map(json.loads,(LOCAL/"dataset.jsonl").read_text(encoding="utf8").splitlines())}
    for line in (LOCAL/"backups.jsonl").read_text(encoding="utf8").splitlines():
        backup=json.loads(line)
        row=raw.get(backup["index"])
        if row and row.get("source")==backup["source"]:
            row.update(menus=backup["menus"],slots=backup["slots"])
    groups={s:[r for r in raw.values() if r["accepted"] and split(r)==s] for s in ["train","dev","test"]}
    optimizer=torch.optim.AdamW(model.parameters(),lr=0.001)
    usable=[]
    for row in groups["train"]:
        try:
            model.run(row,True)
            usable.append(row)
        except ValueError:pass
    if not usable:raise ValueError("No grounded training examples")
    best=-1
    for epoch in range(30):
        random.shuffle(usable)
        for start in range(0,len(usable),32):
            losses=[l for r in usable[start:start+32] for l in model.run(r,True)[1]]
            if losses:
                optimizer.zero_grad()
                torch.stack(losses).mean().backward()
                optimizer.step()
        dev=evaluate(model,groups["dev"])
        positives=sum(row.get("graph") is not None for row in groups["dev"])
        score=sum(ok/(max(1,positives) if row.get("graph") else max(1,len(dev)-positives))
                  for row,(_,ok,_) in zip(groups["dev"],dev))
        if score>best:
            best,best_epoch=score,epoch
            weights={k:v.detach().clone() for k,v in model.state_dict().items()}
        elif epoch-best_epoch>=5:break
    model.load_state_dict(weights)
    dev=evaluate(model,groups["dev"])
    threshold=next((x/100 for x in range(50,101) if risk(dev,x/100)[0]>=.5 and risk(dev,x/100)[1]>=.95),2.)
    test=evaluate(model,groups["test"])
    coverage,lower=risk(test,threshold)
    if coverage<.5 or lower<.95:threshold=2.
    info=dict(hash=catalog_hash,encoder=model.encoder.version,threshold=threshold,reviewed=len(raw),
              accepted=sum(len(x) for x in groups.values()),training=len(usable),splits={k:len(v) for k,v in groups.items()},
              testCorrect=sum(x[1] for x in test),coverage=coverage,lower95=lower)
    def pairs(row):
        names=[n["id"] for n in (row.get("graph") or {}).get("nodes",[])]
        return {(a,b) for i,a in enumerate(names) for b in names[i+1:]}
    known_tools={n["id"] for r in usable for n in (r.get("graph") or {}).get("nodes",[])}
    known_pairs=set().union(*(pairs(r) for r in usable))
    novel=[ok for row,(_,ok,_) in zip(groups["test"],test)
           if any(a in known_tools and b in known_tools for a,b in pairs(row)-known_pairs)]
    info["unseenPair"]={"correct":sum(novel),"total":len(novel)}
    dest=LOCAL/"student.pt"
    torch.save(dict(weights=weights,**info),dest.with_suffix(".tmp"))
    dest.with_suffix(".tmp").replace(dest)
    (LOCAL/"metrics.json").write_text(json.dumps(info,indent=2),encoding="utf8")
    print(json.dumps(info))


if __name__=="__main__":
    sys.stdin.reconfigure(encoding="utf8")
    sys.stdout.reconfigure(encoding="utf8")
    torch.set_num_threads(2)
    random.seed(51)
    torch.manual_seed(51)
    snapshot=json.loads((LOCAL/"contracts.json").read_text(encoding="utf8"))
    model=Student(snapshot["contracts"],Encoder(Path(os.environ["MINILM_MODEL_DIR"])))
    if sys.argv[1]=="train":
        train(model,snapshot["hash"])
    else:
        artifact=torch.load(LOCAL/"student.pt",map_location="cpu",weights_only=True)
        if artifact["hash"]!=snapshot["hash"] or artifact["encoder"]!=model.encoder.version:raise ValueError("Model snapshot mismatch")
        model.load_state_dict(artifact["weights"])
        model.eval()
        with torch.no_grad():
            for line in sys.stdin:
                try:
                    row=json.loads(line)
                    if row["hash"]!=artifact["hash"]:raise ValueError("Catalog changed")
                    out,_=model.run(row)
                    out["high"]=out["status"]=="approved" and out["confidence"]>=artifact["threshold"]
                    print(json.dumps(out),flush=True)
                except Exception as e:print(json.dumps({"error":str(e)}),flush=True)
