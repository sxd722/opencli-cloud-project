"""Check frozen IO, strict rejection, semantic near misses and a local HTTP round trip."""
import json
import subprocess
import sys
import tempfile
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

from language import CASES, ROOT, score

refs = json.loads((ROOT / "references.json").read_text(encoding="utf-8-sig"))
cases = {c["id"]: c for c in CASES}


def check():
    n=0
    for cid, formats in refs.items():
        expected_formats={"flow","ssa","cards"} if cases[cid]["tier"]=="common" else {"flow","ssa"}
        assert set(formats)==expected_formats
        for fmt, raw in formats.items():
            result=score(cases[cid],fmt,raw)
            assert result["exact"], (cid,fmt,result)
            n+=1
    assert set(refs)==set(cases)
    negatives=[
        ("film","flow",'a = douban.search("Arrival")\na = douban.subject(a)'),
        ("film","flow",'b = douban.subject(a)\na = douban.search("Arrival")'),
        ("film","flow",'a = douban.search("Arrival")\nb = douban.subject(b)'),
        ("film","flow",'a = douban.search("Arrival")\nb = douban.subject(a,"129")'),
        ("film","flow",'a = douban.search("Arrival",)'),
        ("film","flow",'a = douban.search("Arrival")\nb = douban.search("Dune")'),
        ("film","flow",'a = douban.search("Arrival")\nb = imdb.title(a)'),
        ("no-cross","flow",'a = douban.search("Alien")\nb = imdb.title(a)'),
        ("film","flow",'请看：\na = douban.search("Arrival")'),
        ("film","ssa",'{"steps":[],"steps":[]}'),
        ("film","ssa",'{"steps":[{"as":"a","tool":"douban.search","args":{"query":"Arrival"}},{"as":"b","tool":"douban.subject","bind":"$a","args":{"id":"0"}}]}'),
        ("rail","flow",'a = 12306.trains("A","B","2026-02-30")'),
        ("film","cards",'{"name":"cards_1_2_3_4","args":{}}'),
        ("destination","flow",'x = wttr.forecast(destination(y))')
    ]
    for cid,fmt,raw in negatives:
        assert not score(cases[cid],fmt,raw)["compiled"], (cid,raw)
    wrong=[
        ("fanout",refs["fanout"]["flow"].replace('downloads(p,','downloads(m,')),
        ("origin",refs["origin"]["flow"].replace('origin(t)','destination(t)')),
        ("rail",refs["rail"]["flow"].replace('2026-12-02','2026-12-03')),
        ("write",'a = npm.search("release")'),
        ("strict",'clarify("query")'),
    ]
    for cid,raw in wrong:
        result=score(cases[cid],"flow",raw)
        assert result["compiled"] and not result["exact"], (cid,result)
    assert score(cases["fanout"],"flow",'z=npm.search("toml")\ny=npm.downloads(z,"last-week")\nx=npm.package(z)')["exact"]
    print(f"Reference outputs {n}/{n}, rejected {len(negatives)}/{len(negatives)}, semantic negatives {len(wrong)}/{len(wrong)}, equivalent graph OK")
    return n


def loopback(n):
    by_text={c["input"]:c for c in CASES}
    class Handler(BaseHTTPRequestHandler):
        def log_message(self,*args): pass
        def reply(self,data):
            out=json.dumps(data).encode()
            self.send_response(200);self.send_header("Content-Length",str(len(out)));self.end_headers();self.wfile.write(out)
        def do_GET(self):
            self.reply({"data":[{"id":"fixture"}]})
        def do_POST(self):
            req=json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            system,user=req["messages"]
            assert set(req)=={"model","messages","temperature","max_tokens","stream"}
            fmt="flow" if "每行 别名" in system["content"] else "ssa" if '{"steps":[' in system["content"] else "cards"
            cid=by_text[user["content"]]["id"]
            self.reply({"model":"fixture","choices":[{"finish_reason":"stop","message":{"content":refs[cid][fmt]}}]})
    with HTTPServer(("127.0.0.1",0),Handler) as server, tempfile.TemporaryDirectory() as temp:
        thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
        try:
            dest=Path(temp)/"run"
            subprocess.run([sys.executable,"-B",str(ROOT/"bench.py"),"run","--model","fixture","--base",
                            f"http://127.0.0.1:{server.server_port}/v1","--out",str(dest)],check=True,stdout=subprocess.PIPE)
            rows=[json.loads(s) for s in (dest/"results.jsonl").read_text(encoding="utf8").splitlines()]
            assert len(rows)==n and all(x["exact"] for x in rows)
            print(f"Loopback API, persisted raw outputs and report: {len(rows)}/{n} (fixture responses, no model)")
        finally:
            server.shutdown();thread.join()


if __name__=="__main__":
    loopback(check())
