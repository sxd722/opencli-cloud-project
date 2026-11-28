"""Isolated checkpoint worker. No teacher, confidence routing or network calls."""
import json
import os
import sys
from pathlib import Path
import torch
from student import Encoder, LOCAL, Student

sys.stdin.reconfigure(encoding="utf8")
sys.stdout.reconfigure(encoding="utf8")
torch.set_num_threads(2)
spec = json.loads((LOCAL / "contracts.json").read_text(encoding="utf8"))
checkpoint = torch.load(LOCAL / sys.argv[1], weights_only=True, map_location="cpu")
model = Student(spec["contracts"], Encoder(Path(os.environ["MINILM_MODEL_DIR"])))
assert checkpoint["encoder"] == model.encoder.version and checkpoint["hash"] == spec["hash"]
model.load_state_dict(checkpoint["weights"])
model.eval()
print(json.dumps({"training": checkpoint["training"], "hash": checkpoint["hash"]}), flush=True)
with torch.inference_mode():
    for line in sys.stdin:
        row = json.loads(line)
        out, _ = model.run(row)
        if row.get("probeBindings"):
            # Same features and legal upstream options as Student.run. Supply ONLY the
            # correct tool prefix to isolate the binding head from selection/span errors.
            seen = ["12306.trains"]
            out["givenTools"] = {}
            for target in ["12306.price", "12306.train"]:
                options = ["独立取值"] + [s for s in seen if model.catalog[target]["bindings"].get(s)]
                v = torch.stack([model.vec(s) for s in options])
                scores = model.heads["binding"](torch.cat([v, v * model.vec(row["text"]), v * model.toolvec(target)], dim=1))
                out["givenTools"][target] = options[scores[:, 0].argmax().item()]
                seen.append(target)
        print(json.dumps(out), flush=True)
