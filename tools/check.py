"""Validate private inventory, render tables, never modify source books."""
import argparse
import json
import os
import hashlib
import re
import subprocess
from collections import Counter, defaultdict
from copy import deepcopy
from pathlib import Path
from urllib.parse import unquote

ROOT = Path(__file__).resolve().parents[1]
LOCAL = ROOT / "local"
DATA = LOCAL / "lesson-01/manifest.json"
TABLE = DATA.with_name("doi-chieu.md")
REPORT = LOCAL / "NGHIEM-THU-01.md"
START, STOP = "<!-- inventory:start -->", "<!-- inventory:end -->"
BOXES = "notice invite weather intro traits"
SGK = BOXES + " extra end"
WORK = "task wm gloss"


def require(condition, message):
    if not condition:
        raise ValueError(message)


def unique(pairs):
    obj = dict(pairs)
    require(len(obj) == len(pairs), "Trùng khóa JSON")
    return obj


def read(path):
    return path.read_text(encoding="utf-8-sig")


def validate(d, index):
    require(d["schemaVersion"] == d["lesson"] == 1 and d["private"], "Lược đồ")
    sources = d["sources"]
    w = sources["w"]["pdfByPrintedPage"]
    require(len(w) == 103 and sorted(set(w)) == w, "Thứ tự workbook")
    blank = set(sources["w"]["blank"])
    require(not set(w) & blank and set(w) | {p for p in blank if p >= 17}
            == set(range(17, sources["w"]["pdfPages"] + 1)), "Trang trắng")
    coverage = d["coverage"]
    require(len(coverage) == len(index["lessons"]) == 20, "Phạm vi")
    totals = Counter()
    for num, (record, base) in enumerate(zip(coverage, index["lessons"]), 1):
        require(record["number"] == num, "Thứ tự bài")
        s, k, wb = record["s"], record["k"], record["w"]
        t, b, u = base["textbook"], base["kanji"], base["workbook"]
        require(s["ja"] == base["ja"] and s["pdf"] == [t["pdfStartRight"], t["pdfEndLeft"]]
                and s["printed"] == [t["printedStart"], t["printedEnd"]], "Biên SGK")
        if b:
            require(k["ja"] == b["title"] and k["pdf"][0] == b["pdfStartRight"]
                    and k["printed"][0] == b["printedStart"], "Biên chương")
            require(k["pdf"][1] == (coverage[num]["k"]["pdf"][0] if num < 10 else 102)
                    and k["lastSide"] == ("left" if num < 10 else "right")
                    and k["printed"][1] == k["printed"][0] + (17 if num < 10 else 16), "Cuối chương")
            require(k["targets"] == list(map(len, b["targetGroups"]))
                    and len(k["readings"]) == 4 and sum(k["readings"]) == len(b["readingItems"]), "Tổng chương")
            for field in ("targets", "readings"):
                totals[field] += sum(k[field])
        else:
            require(k is None, "Dư chương")
        require(wb["toc"] == u["printedTocStart"], "Mục lục")
        if wb["pdf"]:
            end = min(len(w), coverage[num]["w"]["toc"] - 1)
            require(wb["pdf"] == [u["pdfStart"], w[end-1]] and wb["printed"] == [wb["toc"], end]
                    and wb["pdf"][0] == w[wb["toc"]-1], "Biên workbook")
        else:
            require(not u["pdfStart"], "Thiếu mốc")
        for key in sources:
            v = record[key]
            if v and v["pdf"]:
                lo, hi = v["pdf"]
                require(1 <= lo <= hi <= sources[key]["pdfPages"], "Phạm vi PDF")
    require(totals == dict(targets=356, readings=42), "Tổng cấp")

    rows = d["items"]
    ids = {x["id"]: x for x in rows}
    require(len(ids) == len(rows), "Trùng ID")
    positions, orders, groups = set(), set(), defaultdict(list)
    expected = {"end":[30,8,29,12], "grammar":[3]*4, "kanji":coverage[0]["k"]["targets"],
                "read":coverage[0]["k"]["readings"], "task":[9,10,29,44]}
    for x in rows:
        c, g, j = x["list"], x["group"], x["order"]
        require(c in d["lists"] and x["lesson"] == 1 and g in range(5)
                and x["ja"] and x["type"] and x["senseId"] and x["vi"] and x["locations"], "Trường bắt buộc")
        require(x["transcription"] in ("visual", "pending", "excluded")
                and (x["transcription"] == "visual" or x["note"]) and x["reviewEligible"] is False, "Trạng thái")
        require((c,g,j) not in orders, "Trùng thứ tự")
        orders.add((c,g,j))
        groups[c,g].append(j)
        for ref in x.get("related", []):
            require(ref in ids and ref != x["id"], "Liên kết ID")
        for loc in x["locations"]:
            key, p, side = loc["source"], loc["pdf"], loc["side"]
            require(key in sources and 1 <= p <= sources[key]["pdfPages"], "Trang ngoài tệp")
            if key == "w":
                require(side == "whole" and (p == 7 or p in w[:10]), "Sai trang đơn")
                pr = "ii" if p == 7 else w.index(p)+1
            else:
                require(side in ("left","right"), "Sai nửa")
                right = side == "right"
                if key == "s":
                    require((p == 1 and not right) or (p == 151 and right)
                            or 15 <= p*2+8+right <= 26, "Sai biên SGK")
                    pr = None if p == 1 else p*2+8+right
                else:
                    require((p == 7 and not right) or (p == 9 and right)
                            or 5 <= p*2-24+right <= 22, "Sai biên Kanji")
                    pr = {7:"xvi",9:"xxi"}.get(p,p*2-24+right)
            require(pr == loc["printed"], "Trang in")
            pos = (key,p,side,c,g,x["ja"],loc["zone"])
            require(pos not in positions, "Lặp vị trí")
            positions.add(pos)
        if c in ("kanji","read","grammar"):
            require(len(x["locations"]) == 2 and g and x.get("reading", True), "Thiếu đối chiếu")
            page = x["locations"][1]
            if c == "grammar":
                require(x["locations"][0]["pdf"] == 151 and x["connections"]
                        and (page["pdf"], page["side"]) ==
                        ([(5,"left"),(5,"right"),(6,"left") if j<3 else (6,"right"),(7,"left")][g-1]), "Vị trí dòng")
            else:
                require(x["locations"][0]["pdf"] == 9 and page["pdf"] == 13+2*g
                        and page["side"] == "right" and x["reading"], "Bảng chữ")
                if c == "kanji":
                    require(x["serial"] == (g-1)*9+j and x["ja"] in x["context"]["ja"], "Số chữ")
    for (c,g), seq in groups.items():
        require(seq == list(range(1,len(seq)+1)), "Thứ tự "+c)
    for c, counts in expected.items():
        require([len(groups[c,g]) for g in range(1,5)] == counts, "Tổng nhóm "+c)
    for c, spec in d["lists"].items():
        count = len(select(d,c))
        require(count and (spec["expected"] is None or count == spec["expected"]), "Tổng "+c)
    k = index["lessons"][0]["kanji"]
    require(["".join(x["ja"] for x in select(d,"kanji") if x["group"]==g) for g in range(1,5)]
            == k["targetGroups"] and [x["ja"] for x in select(d,"read")] == k["readingItems"], "Trật tự chữ")
    path = d["path"]
    refs = [path["from"], path["via"], *path["targets"]]
    require(all(i in ids for i in refs) and len(set(refs)) == 4 and not path["reviewEligible"], "Đường học")
    require("".join(ids[i]["ja"] for i in path["targets"]) == ids[path["via"]]["ja"]
            and ids[path["from"]]["reading"] == path["answer"], "Liên kết hoặc đáp án")


def select(d, codes):
    return [x for x in d["items"] if x["list"] in codes.split()]


def locstr(loc):
    side = {"left":"T", "right":"P", "whole":"Đ"}[loc["side"]]
    return f'{loc["source"].upper()}{loc["pdf"]}{side}/{loc["printed"] or "—"} {loc["zone"]}'.strip()


def mdrow(*fields):
    return "| " + " | ".join(str(y).replace("|","&#124;") for y in fields) + " |"


def grid(labels):
    return [mdrow(*labels),mdrow(*(["---"]*len(labels)))]


def metrics(d, codes, name, expected=None):
    a = select(d,codes)
    statuses = Counter(x["transcription"] for x in a)
    return mdrow(name, expected if expected is not None else "Chưa xác định", len(a),
                 len({x["senseId"] for x in a}), statuses["visual"],statuses["pending"],statuses["excluded"])


def render(d):
    out = ["# Bài 1 · " + d["items"][0]["ja"], "",
           "[Nghiệm thu](../NGHIEM-THU-01.md) · [Nguồn](../SOURCE_AUDIT.md) · [JSON](manifest.json)", "",
           "Mọi dòng thuộc bài 1. S = SGK, K = Kanji, W = workbook. T/P/Đ = trái/phải/toàn trang. "
           "Sau dấu / là trang in. G.N là nhóm và số trong nhóm của từng danh sách. 0 chỉ phần chung. "
           "ID không đổi khi sắp xếp. Mã sn dùng chung cho các lần cùng nghĩa trong phạm vi đếm.", "",
           "Dạng Nhật theo sách, dấu … có thể nối hai phần cách quãng. Nghĩa Việt, cách nối mở rộng và quan hệ là diễn giải biên tập. "
           "Ảnh = đã so chữ với ảnh tại máy. Chờ = cần rà lại. Tất cả chưa cấp thẻ. "
           "Dấu ＊ ở hàng âm K theo chú giải K5P, âm ngoài bảng thường dụng. Sau mũi tên là từ và cách đọc trong ngữ cảnh, nghĩa Việt theo từ đó.", "",
           "## Sổ đếm", ""]
    out += grid(["Danh sách","Dự kiến","Ghi","Phân biệt","Ảnh","Chờ","Loại"])
    for c,spec in d["lists"].items():
        out.append(metrics(d,c,spec["name"],spec["expected"]))
    for c,spec in d["lists"].items():
        out += ["", "## "+spec["name"], ""]
        out += grid(["G.N · ID","Tiếng Nhật","Nghĩa hoặc nhiệm vụ","Vị trí","So chữ · mã nghĩa","Ghi chú"])
        for x in select(d,c):
            label = {"visual":"Ảnh","pending":"Chờ","excluded":"Loại"}[x["transcription"]]
            ja, note = x["ja"], x["note"]
            if "reading" in x:
                ja += " · "+x["reading"]
            if "context" in x:
                ja += " → {ja}（{kana}）".format(**x["context"])
            if c == "grammar":
                ja += "<br>Trong bài " + x["bodyLabel"] + "<br>Ngoặc " + (x["sourcePattern"] or "—")
                note = "Cách nối " + " · ".join(x["connections"]) + ". " + note
            if "related" in x:
                note += " → " + ", ".join(x["related"])
            out.append(mdrow("{group}.{order} · {id}".format(**x),ja,x["vi"],
                        "<br>".join(map(locstr,x["locations"])),label+" · "+x["senseId"], note or "—"))
    path = d["path"]
    out += ["", "## Ví dụ tự biên soạn · không có lịch", "",
            path["from"]+" → "+path["via"]+" → "+" + ".join(path["targets"]), "",
            path["prompt"]+" "+path["instruction"], "", "**"+path["answer"]+"** · "+path["reason"]]
    return "\n".join(out)+"\n"


def summary(d):
    rows = d["items"]
    out = [START, "", "## Danh mục Bài 1 theo nguồn", "",
           f'**{len(rows)} dòng** · {sum(x["transcription"]=="visual" for x in rows)} đã so ảnh · '
           f'{sum(x["transcription"]=="pending" for x in rows)} chờ · '
           f'{sum(x["reviewEligible"] for x in rows)} sẵn sàng ôn.', ""]
    out += grid(["Danh sách","Dự kiến","Ghi","Phân biệt","Ảnh","Chờ","Loại"])
    for codes,name,n in [
        ("theme activity can box extension","S · Khung bài và mục tiêu",17),
        ("grammar","S · Dòng ngữ pháp",12),("end","S · Cuối bài",None),
        (BOXES,"S · Năm khung",None),("extra","S · Bài đọc",None),
        ("kt kc","K · Chủ đề và Can-do",9),("kanji","K · Chữ đích",36),("read","K · Chỉ đọc",10),
        ("wt wg wc wb","W · Nhiệm vụ và bảng đầu sách",15),
        ("task","W · Từ và cụm luyện",None),("wm","W · Dấu hiệu ngữ pháp",None),
        ("gloss","W · Chú thích",None),("trace","S/K/W · Minh họa",2)]:
        out.append(metrics(d,codes,name,n))
    out += ["","**Gộp theo nghĩa trong lớp từ và biểu đạt**",""]
    out += grid(["Phạm vi","Lần","Mục riêng","Có thêm so với S"])
    base = {x["senseId"] for x in select(d,SGK)}
    for codes,name in [(SGK,"S · cả ba lớp"),("task gloss","W · luyện và chú thích"),
                       (SGK+" task gloss","Hợp S và W")]:
        subset = select(d,codes)
        senses = {x["senseId"] for x in subset}
        out.append(mdrow(name,len(subset),len(senses),len(senses-base)))
    out += ["","**Các mục W có thêm theo đơn vị đếm** · Đọc cùng quy tắc gộp dưới bảng phạm vi.", ""]
    extra = defaultdict(list)
    used = set(base)
    for x in sorted(select(d,"task gloss"), key=lambda item:item["locations"][0]["pdf"]):
        if x["senseId"] not in used:
            used.add(x["senseId"])
            extra[x["locations"][0]["pdf"],x["list"]].append(x["ja"])
    out += grid(["PDF W","Lớp","Lần đầu ghi trong W"])
    for (page,code),forms in extra.items():
        out.append(mdrow(page,"Luyện" if code=="task" else "Chú thích"," · ".join(forms)))
    if any(x["transcription"]=="pending" for x in rows):
        out += ["", "Các dòng chờ", ""]
    for x in rows:
        if x["transcription"]=="pending":
            out.append(f'- {x["id"]} · {x["ja"]} · {locstr(x["locations"][0])} · {x["note"]}')
    out += ["","## Phạm vi 20 bài", "",
            "Cột nguồn ghi PDF rồi đến trang in trong ngoặc. Mỗi hàng chỉ đặt cạnh nhau theo số, không khẳng định nội dung tương đương. "
            "K ghi số chữ đích + số mục đọc. W tính đến trang có số in cuối, bỏ trang chèn khi tra.", ""]
    out += grid(["Bài · tên S","S","K · Trung cấp 1","W"])
    for r in d["coverage"]:
        s,k,w = (r[a] for a in "skw")
        def span(v,first="",last=""):
            return f'{v["pdf"][0]}{first}–{v["pdf"][1]}{last} ({v["printed"][0]}–{v["printed"][1]})'
        def alt(v):
            return (v["ja"]+" · ") if v["ja"]!=s["ja"] else ""
        ks = "Ngoài tập" if not k else (alt(k)+span(k,"P","T" if k["lastSide"]=="left" else "P")+
              f' · {sum(k["targets"])} + {sum(k["readings"])}'+(" · thiếu 172–173" if r["number"]==10 else ""))
        ws = (alt(w)+span(w)+(" · dở" if r["number"]==12 else "")) if w["pdf"] else f'Chỉ mục lục, in {w["toc"]}'
        out.append(mdrow(str(r["number"])+" · "+s["ja"],span(s,"P","T"),ks,ws))
    return "\n".join(out+["",STOP])


def project_files():
    """Inspect authored files and release output. Prune only npm's generated tree."""
    for folder, dirs, names in os.walk(ROOT):
        base = Path(folder)
        for name in dirs + names:
            path = base / name
            require(not path.is_symlink() and not getattr(path, "is_junction", lambda: False)()
                    and path.resolve() == path, "Liên kết tệp " + name)
        if base == ROOT and "node_modules" in dirs:
            require((ROOT/"package-lock.json").is_file(), "Thiếu lockfile")
            dirs.remove("node_modules")
        for name in names:
            yield base / name


def allowed_public(f):
    rel = f.relative_to(ROOT).as_posix()
    if rel.startswith("dist/"):
        return rel == "dist/index.html" or re.fullmatch(
            r"dist/assets/[\w.-]+-[\w-]{8,}\.(?:js|css|woff2|png|svg|js\.map|css\.map)", rel)
    return rel in {
        "AGENTS.md", ".gitignore", "README.md", "package.json", "package-lock.json",
        "tsconfig.json", "vite.config.ts", "eslint.config.js", "app/index.html",
        "app/src/art/station.png", "app/src/demo/station.json", "tools/check.py", "tools/serve.mjs", "tools/release.mjs",
    } or re.fullmatch(
        r"docs/[\w-]+\.md|app/src/(?:[\w-]+/)*[\w.-]+\.(?:ts|tsx|css)|tests/[\w.-]+\.(?:ts|mjs)", rel)


def check_files(d):
    for s in d["sources"].values():
        book = ROOT.parent / s["file"]
        require(book.resolve().parent == ROOT.parent and
                hashlib.sha256(book.read_bytes()).hexdigest() == s["sha256"], "Đổi tệp nguồn")
    require(LOCAL.resolve().parent == ROOT and "/local/" in read(ROOT/".gitignore").splitlines(), "Vùng riêng")
    links = 0
    for f in project_files():
        public = LOCAL not in f.parents
        if public:
            require(allowed_public(f), "Ngoài danh sách cho phép "+str(f))
            if f.suffix in (".png", ".woff2"):
                payload = f.read_bytes()
                magic = b"wOF2" if f.suffix == ".woff2" else b"\x89PNG\r\n\x1a\n"
                require(payload.startswith(magic), "Sai định dạng tài nguyên")
                if f.suffix == ".png":
                    require(payload == (ROOT/"app/src/art/station.png").read_bytes(), "Ảnh ngoài demo")
                    require(hashlib.sha256(payload).hexdigest() ==
                            "5ad621157bf738f0de15654b68b755122b0fc7e48ae4ace96f8d633005edf5af",
                            "Ảnh minh họa thay đổi")
                shared = payload.decode("utf8", errors="ignore")
            else:
                shared = read(f)
            require(not any(s["file"] in shared or s["sha256"] in shared for s in d["sources"].values())
                    and not any(x["ja"] in shared for x in d["items"] if len(x["ja"]) >= 6), "Nội dung riêng")
        if f.suffix == ".md":
            for link in re.findall(r"\]\(([^)]+)\)",read(f)):
                if link.startswith(("https://","http://")):
                    continue
                target = (f.parent/unquote(link.split("#")[0])).resolve()
                require(target.is_file() and ROOT.parent in target.parents, "Hỏng liên kết "+link)
                if public:
                    require(ROOT in target.parents and LOCAL not in target.parents,"Liên kết riêng")
                links += 1
    repo = subprocess.run(["git","rev-parse","--show-toplevel"],cwd=ROOT,capture_output=True)
    if repo.returncode == 0:
        tracked = subprocess.check_output(["git","ls-files","--","local"],cwd=ROOT)
        require(not tracked, "Git đang theo dõi tệp riêng")
        subprocess.run(["git","check-ignore","-q","local/lesson-01/manifest.json"],cwd=ROOT,check=True)
    print("OK links",links,"privacy, source hashes. Git", "checked" if not repo.returncode else "N/A")


def negative(d,index):
    for name in ("id","ref","range","half","repeat","group","blank"):
        altered = deepcopy(d)
        a = select(altered,"kanji")[0]
        loc = a["locations"][-1]
        if name == "id":
            a["id"] = altered["items"][0]["id"]
        elif name == "ref":
            a["related"] = ["broken"]
        elif name == "range":
            loc["pdf"] = 999
        elif name == "half":
            loc["side"] = "left"
        elif name == "repeat":
            a["locations"].append(loc)
        elif name == "group":
            altered["items"].remove(select(altered,"grammar")[-1])
        else:
            select(altered,"task")[0]["locations"][0]["pdf"] = 18
        try:
            validate(altered,index)
        except ValueError as exc:
            print("Rejected",name,exc)
        else:
            raise ValueError("Không bắt được "+name)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--write", action="store_true")
    parser.add_argument("--negative", action="store_true")
    options = parser.parse_args()
    d = json.loads(read(DATA),object_pairs_hook=unique)
    index = json.loads(read(ROOT.parent/"lo-trinh/muc-luc.json"),object_pairs_hook=unique)
    validate(d,index)
    if options.negative:
        negative(d,index)
    report = read(REPORT)
    require(report.count(START)==report.count(STOP)==1 and report.index(START)<report.index(STOP), "Mốc báo cáo")
    narrative = report.split(START)[0]+report.split(STOP)[1]
    identifiers = set(re.findall(r"\b[a-z]+-[0-9a-f]{10}\b",narrative))
    require(identifiers <= {x["id"] for x in d["items"]}, "ID hỏng trong báo cáo")
    result = report.split(START)[0]+summary(d)+report.split(STOP)[1]
    if options.write:
        TABLE.write_text(render(d), encoding="utf8")
        REPORT.write_text(result, encoding="utf8")
    require(read(TABLE) == render(d) and read(REPORT) == result, "Lệch bảng hoặc báo cáo")
    check_files(d)
    print("OK JSON, IDs, refs, positions, totals, Markdown",len(d["items"]),"rows",
          sum(len(x["locations"]) for x in d["items"]),"locations")


if __name__ == "__main__":
    main()
