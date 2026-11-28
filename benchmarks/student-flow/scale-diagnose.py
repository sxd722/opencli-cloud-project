"""Inspect independent wording, retrieval ceilings and each decision given the correct prefix."""
import json
import os
import random
import sys
from collections import Counter
from pathlib import Path

import torch
from student import Encoder, LOCAL, Student, key, risk

OUT=LOCAL/"scale"


@torch.inference_mode()
def main():
    torch.set_num_threads(2)
    size=int(sys.argv[1]) if len(sys.argv)>1 else 9000
    rows=list(map(json.loads,(OUT/"challenges.jsonl").read_text(encoding="utf8").splitlines()))
    snapshot=json.loads((LOCAL/"contracts.json").read_text(encoding="utf8"))
    model=Student(snapshot["contracts"],Encoder(Path(os.environ["MINILM_MODEL_DIR"])))
    ckpt=torch.load(OUT/("student-"+str(size)+".pt"),weights_only=True,map_location="cpu")
    model.load_state_dict(ckpt["weights"])
    summary={}
    outcomes={}
    audit=[]
    for split in ["dev","test","novel","free","frozen","pilotNatural"]:
        subset=[r for r in rows if r["split"]==split]
        counts=Counter()
        decisions=Counter()
        scores=[]
        audit_indices=set(random.Random(314).sample(range(len(subset)),min(60,len(subset)))) if split in ("test","novel") else set()
        for index,r in enumerate(subset):
            graph=r.get("graph") or {"nodes":[],"links":[]}
            truth=r["source"].replace('("','.').replace('")','') if r.get("status") else "STOP"
            ids=[n["id"] for n in graph["nodes"]]
            narrow=r["hits"]
            oracle=narrow.copy()
            for missing in (i for i in ids if i not in oracle):
                pos=max(i for i,id_ in enumerate(oracle) if id_ not in ids)
                oracle[pos]=missing
            def compare(out):
                return out["decision"]==truth and key(out["graph"])==key(graph)
            for name,hits in [("top14",narrow),("top32",r["wide"]),("oracle14",oracle)]:
                out,_=model.run({"text":r["text"],"hits":hits,"today":r["today"]})
                ok=compare(out)
                counts[name+"Correct"]+=int(ok)
                counts[name+"Recall"]+=int(set(ids).issubset(hits))
                if name=="top14":
                    scores.append((out["confidence"],ok,out["status"]=="approved"))
                    if index in audit_indices:
                        audit.append(dict(split=split,text=r["text"],gold=r["source"],ids=r["ids"],hits=hits,
                                          graph=out["graph"],decision=out["decision"],exact=ok))
                    if ok and graph["links"]:counts["linkedCorrect"]+=1
                    if graph["links"]:counts["linkedN"]+=1
            # Score each ambiguous choice independently using its true preceding decisions.
            record=Counter()
            def capture(head,xs,q,context,target,col,prior):
                v=torch.stack(xs)
                logits=model.heads[head](torch.cat([v,v*q,v*context],dim=1))[:,col]
                if prior is not None:logits+=prior
                record[head+"Choices"]+=1
                record[head+"Hits"]+=int(logits.argmax().item()==target)
            try:
                model.run(dict(r,hits=oracle),gold=True,capture=capture)
                decisions.update(record)
            except ValueError:
                decisions["unrepresentableRows"]+=1
        counts["n"]=len(subset)
        outcomes[split]=scores
        summary[split]={"plans":dict(counts),"teacherForced":dict(decisions)}
    # Lock a threshold using dev only, then expose risk and coverage on untouched splits.
    dev=outcomes["dev"]
    best=None
    for threshold in sorted({v[0] for v in dev if v[2]}):
        selected=[ok for c,ok,g in dev if g and c>=threshold]
        if len(selected)>=30 and risk(dev,threshold)[1]>=.90:
            best=threshold
            break
    for k,scores in outcomes.items():
        selected=[ok for c,ok,g in scores if best is not None and g and c>=best]
        summary[k]["selective"]={"threshold":best,"accepted":len(selected),"correct":sum(selected)}
    (OUT/("diagnostics-"+str(size)+".json")).write_text(json.dumps(summary,indent=2),encoding="utf8")
    (OUT/("audit-input-"+str(size)+".json")).write_text(json.dumps(audit,ensure_ascii=False),encoding="utf8")
    print(json.dumps({k:[v["plans"]["top14Correct"],v["plans"]["n"]] for k,v in summary.items()}))


if __name__=="__main__":main()
