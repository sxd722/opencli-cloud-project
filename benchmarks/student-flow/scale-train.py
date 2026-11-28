"""Learning curve, full autoregressive evaluation, and export with the existing three MLPs."""
import copy
import json
import math
import os
import random
import sys
import time
from collections import Counter, defaultdict
from pathlib import Path

import torch
from torch.nn import functional as F

from student import Encoder, LOCAL, Student, key

OUT = LOCAL / "scale"
SEED = 814
NAMES = ["tools", "binding", "span"]


class Decisions:
    """Store candidate indices into one embedding bank instead of copying every candidate matrix."""
    def __init__(self):
        self.vectors = []
        self.address = {}
        self.rows = []
        self.owner = None

    def index(self, v):
        addr = v.data_ptr()
        if addr not in self.address:
            self.address[addr] = len(self.vectors)
            self.vectors.append(v)
        return self.address[addr]

    def capture(self, head, xs, q, context, target, col, prior):
        self.rows.append((self.owner, head, [self.index(x) for x in xs], self.index(q), self.index(context),
                          target, col, prior.tolist() if prior is not None else [0.]*len(xs)))

    def build(self, student, train):
        usable = 0
        for owner, row in enumerate(train):
            self.owner = owner
            start = len(self.rows)
            ids = row["ids"]
            # Supervise the planner when retrieval misses; evaluation always gets the original candidates.
            hits = list(row["hits"])
            for missing in (i for i in ids if i not in hits):
                replace = next(j for j in reversed(range(len(hits))) if hits[j] not in ids)
                hits[replace] = missing
            try:
                student.run(dict(row,hits=hits),gold=True,capture=self.capture)
                usable += 1
            except ValueError as e:
                if str(e) not in ("ungrounded parameter","unrepresentable binding"):raise
                del self.rows[start:]
        self.bank = torch.stack(self.vectors)
        self.vectors.clear()
        self.address.clear()
        self.groups = {}
        for head in NAMES:
            # Length buckets keep short binding decisions and long token spans inexpensive.
            for bucket in [8,16,32,64,128,256]:
                rows = [r for r in self.rows if r[1]==head and (bucket//2<len(r[2]) or bucket==8) and len(r[2])<=bucket]
                if not rows:continue
                width = max(len(r[2]) for r in rows)
                def padded(i,fill):return torch.tensor([r[i]+[fill]*(width-len(r[i])) for r in rows])
                self.groups[head,bucket] = (torch.tensor([r[0] for r in rows]),padded(2,0),
                    torch.tensor([r[3:7] for r in rows]),padded(7,-1e6))
        self.rows.clear()
        return usable

    def epoch(self, model, optimizer, size, scale):
        batches = []
        for group, (owners,*_) in self.groups.items():
            subset = torch.where(owners<size)[0]
            for ids in subset[torch.randperm(len(subset))].split(128):
                if len(ids):batches.append((group,ids))
        random.shuffle(batches)
        for group,idx in batches:
            _,ids,info,prior = self.groups[group]
            candidates = self.bank[ids[idx]]
            q,ctx,target,col = info[idx].T
            x=torch.cat((candidates,candidates*self.bank[q,None,:]*scale,candidates*self.bank[ctx,None,:]*scale),dim=-1)
            scores=model.heads[group[0]](x)
            scores=scores.gather(2,col[:,None,None].expand(-1,scores.shape[1],1)).squeeze(2)+prior[idx]
            loss=F.cross_entropy(scores,target)
            optimizer.zero_grad(set_to_none=True)
            loss.backward()
            optimizer.step()


def inference_weights(model, scale):
    weights=copy.deepcopy(model.state_dict())
    for name in NAMES:
        w=weights["heads."+name+".0.weight"]
        w[:,w.shape[1]//3:] *= scale
    return weights


@torch.inference_mode()
def assess(model,rows,fixed=False):
    counts=Counter()
    failures=[]
    for r in rows:
        hits=r["fixed"] if fixed else r["hits"]
        out,_=model.run({"text":r["text"],"today":r["today"],"hits":hits})
        truth=r.get("graph") or {"nodes":[],"links":[]}
        tools={n["id"] for n in truth["nodes"]}
        proposed={n["id"] for n in out["graph"]["nodes"]}
        complete=tools.issubset(hits)
        same=tools==proposed
        ok=same and key(out["graph"])==key(truth) and out["status"]==r.get("status","approved")
        if r.get("status"):ok=ok and out["decision"]==r["source"].replace('("','.').replace('")','')
        category="stop" if not tools else "linked" if truth["links"] else "single" if len(tools)==1 else "parallel"
        counts.update({"n":1,"correct":int(ok),"allRecalled":int(complete),"exactToolSet":int(same),"conditionalCorrect":int(ok and complete),
                       category+"N":1,category+"Correct":int(ok)})
        if not ok and len(failures)<12:failures.append(dict(text=r["text"],expected=r.get("source") or truth,predicted=out.get("graph") if proposed else out["decision"],recall=complete))
    return dict(counts),failures


def main():
    torch.set_num_threads(min(6,os.cpu_count() or 2))
    torch.manual_seed(SEED)
    random.seed(SEED)
    snapshot=json.loads((LOCAL/"contracts.json").read_text(encoding="utf8"))
    rows=list(map(json.loads,(OUT/"ranked.jsonl").read_text(encoding="utf8").splitlines()))
    splits={k:[r for r in rows if r["split"]==k] for k in ["train","dev","test","novel","frozen"]}
    random.shuffle(splits["train"])
    extend="--extend" in sys.argv
    if extend:
        extra=list(map(json.loads,(OUT/"extra-ranked.jsonl").read_text(encoding="utf8").splitlines()))
        random.shuffle(extra)
        splits["train"].extend(extra)
    enc=Encoder(Path(os.environ["MINILM_MODEL_DIR"]))
    model=Student(snapshot["contracts"],enc)
    predictor=Student(snapshot["contracts"],enc)
    records=Decisions()
    started=time.monotonic()
    usable=records.build(model,splits["train"])
    print("vectorized",usable,"of",len(splits["train"]),round(time.monotonic()-started,1),"seconds",flush=True)
    summary={"usable":usable,"splits":{k:len(v) for k,v in splits.items()},"runs":{}}
    old=torch.load(LOCAL/"student.pt",map_location="cpu",weights_only=True)
    predictor.load_state_dict(old["weights"])
    def score(m):
        results={}
        for k in ["test","novel","frozen","fixed32"]:
            data=splits["frozen" if k=="fixed32" else k]
            metric,errors=assess(m,data,k=="fixed32")
            results[k]={"metric":metric,"examples":errors}
        return results
    if extend:
        summary["runs"]=json.loads((OUT/"results.json").read_text(encoding="utf8"))["runs"]
    else:
        summary["runs"]["pilot"]=score(predictor)
    scale=math.sqrt(records.bank.shape[1])
    for n in ([len(splits["train"])] if extend else [1000,4000,9000]):
        torch.manual_seed(SEED)
        random.seed(SEED)
        model=Student(snapshot["contracts"],enc)
        optimizer=torch.optim.AdamW(model.parameters(),lr=.001)
        best=-1
        epoch_start=time.monotonic()
        history=[]
        for epoch in range(28):
            records.epoch(model,optimizer,n,scale)
            predictor.load_state_dict(inference_weights(model,scale))
            metric,_=assess(predictor,splits["dev"][:300])
            acc=metric["correct"]
            history.append(acc)
            if acc>best:
                best,best_epoch=acc,epoch
                best_weights=copy.deepcopy(predictor.state_dict())
            print("training",n,epoch+1,"dev",acc,"/ 300",int(time.monotonic()-epoch_start),"s",flush=True)
            if epoch-best_epoch>=5:break
        predictor.load_state_dict(best_weights)
        results=score(predictor)
        results.update(validationCorrect=best,epoch=best_epoch+1,history=history,elapsedSeconds=round(time.monotonic()-epoch_start,1))
        summary["runs"][str(n)]=results
        torch.save(dict(weights=best_weights,encoder=enc.version,hash=snapshot["hash"],threshold=2.,training=n),OUT/("student-"+str(n)+".pt"))
        (OUT/"results.json").write_text(json.dumps(summary,ensure_ascii=False,indent=2),encoding="utf8")
        print("complete",n,{k:results[k]["metric"]["correct"] for k in ["test","novel","frozen","fixed32"]},flush=True)


if __name__=="__main__":
    main()
