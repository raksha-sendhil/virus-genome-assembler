#!/usr/bin/env python3
"""
server.py - connects the web dashboard (web/) to the C assembler.

Run it inside WSL, from the project folder:

    python3 server.py            then open http://localhost:8000

It only uses the Python standard library. What it does:
  * builds ./assembler from assembler.c if it is missing or out of date
  * serves the dashboard files from web/
  * runs the real assembler when the dashboard asks, and turns its text
    output into JSON for the page

API (all JSON):
  GET  /api/samples              every sample the dashboard can show
  GET  /api/sample/<key>         result for a sample with default settings
                                 (real samples: the saved run in results/;
                                  simulated: a fresh run with seed 42)
  GET  /api/preview/<key>        a sample's input files (no results)
  POST /api/run                  run the assembler with the given settings
  POST /api/run-stream           the same, streaming each output line live
                                 (one JSON object per line), then the result
  POST /api/download            download a real sample's fragments from ENA
  POST /api/upload?name=<file>   upload your own fragments (FASTQ/FASTA, .gz ok)
  POST /api/upload?name=<file>&key=<upload key>
                                 add the answer genome (FASTA) for an upload
  GET  /api/contigs/<run_id>     download the contigs.fasta of a run
"""

import gzip
import json
import os
import re
import shutil
import subprocess
import sys
import threading
import time
import uuid
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

ROOT = Path(__file__).resolve().parent
WEB = ROOT / "web"
DATA = ROOT / "data"
REAL = DATA / "real"
RESULTS = ROOT / "results"
RUNS = ROOT / "runs"            # one folder per web run (git-ignored)
UPLOADS = ROOT / "uploads"      # uploaded fragment files (git-ignored)
CACHE = Path.home() / "dsa"     # same cache as demo.sh: WSL reads C: slowly
ASSEMBLER = ROOT / ("assembler.exe" if os.name == "nt" else "assembler")

KEEP_RUNS = 30                  # older run folders are deleted
PREVIEW_CONTIGS = 100           # contigs sent to the page (all are in the download)
PREVIEW_LETTERS = 240           # letters of each contig shown on the page
GRAPH_BARS = 1500               # most unitigs found in the genome sent to the graph view
GRAPH_ERRORS = 300              # most unitigs not in the genome sent to the graph view

SAMPLE_ID = re.compile(r"^[A-Z]{3}\d{5,9}$")
STAGE_NAMES = {
    1: "Load genome",
    2: "Load fragments",
    3: "Cut k-mers & count",
    4: "Filter typos",
    5: "Build de Bruijn graph",
    6: "Walk graph",
    7: "Compare with reference",
}

download_locks = {}
download_locks_guard = threading.Lock()
uploads = {}  # upload id -> {"reads": Path, "answer": Path or None, "name": str}


# ===================== BUILD =====================

def build_assembler():
    src = ROOT / "assembler.c"
    if ASSEMBLER.exists() and ASSEMBLER.stat().st_mtime >= src.stat().st_mtime:
        return
    cc = shutil.which("gcc") or shutil.which("cc") or shutil.which("clang")
    if not cc:
        sys.exit("No C compiler found. Run this server inside WSL (sudo apt install gcc).")
    print(f"Building {ASSEMBLER.name} ...")
    subprocess.run([cc, "-O2", "-o", str(ASSEMBLER), str(src)], check=True)


# ===================== SAMPLE CATALOG =====================

def fnum(n):
    """12345 -> '12,345'"""
    return f"{int(n):,}"


def read_text(path, limit=None):
    with open(path, "r", errors="replace") as f:
        return f.read(limit) if limit else f.read()


def head_lines(path, n):
    lines = []
    with open(path, "r", errors="replace") as f:
        for line in f:
            lines.append(line.rstrip("\n")[:200])
            if len(lines) >= n:
                break
    return "\n".join(lines)


def fasta_title(path):
    with open(path, "r", errors="replace") as f:
        first = f.readline().strip()
    return first[1:] if first.startswith(">") else path.stem


def fastq_path(run_id):
    """Where the real fragments of a sample are, or None if not downloaded."""
    for p in (CACHE / f"{run_id}.fastq", REAL / f"{run_id}.fastq"):
        if p.exists() and p.stat().st_size > 0:
            return p
    return None


def saved_summary(run_id):
    """Short summary of the saved run in results/, for the sample list."""
    path = RESULTS / f"{run_id}_vs_consensus.txt"
    if not path.exists():
        return None
    text = read_text(path)
    rec = re.search(r"genome fraction\) : ([\d.]+)%", text)
    con = re.search(r"Contigs\s+: (\d+)", text)
    return {
        "recovered": rec.group(1) if rec else None,
        "contigs": int(con.group(1)) if con else None,
    }


def catalog():
    """Every sample the dashboard can pick, keyed by a stable key."""
    samples = {}

    # Real SARS-CoV-2 runs (ENA / COG-UK) with their official genome
    for ref in sorted(REAL.glob("*.consensus.fasta")):
        run_id = ref.name.replace(".consensus.fasta", "")
        info_path = REAL / f"{run_id}.info"
        method, date = "", ""
        if info_path.exists():
            parts = read_text(info_path).split()
            method = parts[0] if parts else ""
            date = parts[1] if len(parts) > 1 else ""
        summary = saved_summary(run_id)
        recovered = float(summary["recovered"]) if summary and summary["recovered"] else 0
        warning = ""
        if method == "amplicon":
            warning = "Uneven coverage"
        elif recovered and recovered < 99.5:
            warning = "Fragmented"
        samples[run_id] = {
            "key": run_id,
            "id": run_id,
            "mode": "real",
            "category": "recommended" if not warning else "edge",
            "warning": warning,
            "meta": f"United Kingdom {date} · {method}".strip(" ·"),
            "method": method,
            "genome": str(ref.relative_to(ROOT)),
            "fastqReady": fastq_path(run_id) is not None,
            "saved": summary,
            "defaults": {"k": 31, "min": 0, "strands": 2},
        }

    # Simulated: the fake sequencing machine cuts a known genome at random
    sim = [("sars_cov2", DATA / "sars_cov2.fasta", "SARS-CoV-2 (Wuhan-Hu-1)")]
    for ref in sorted((DATA / "other").glob("*.fasta")):
        sim.append((f"other_{ref.stem}", ref, ref.stem.replace("_", " ")))
    for key, ref, label in sim:
        if not ref.exists():
            continue
        samples[key] = {
            "key": key,
            "id": label,
            "mode": "simulated",
            "category": "other",
            "warning": "",
            "meta": f"Simulated · {fasta_title(ref)[:60]}",
            "genome": str(ref.relative_to(ROOT)),
            "fastqReady": True,
            "saved": None,
            "defaults": {"k": 31, "min": 0, "strands": 2,
                         "len": 100, "cov": 20, "err": 0.01, "seed": 42},
        }

    # The 8-letter teaching example
    if (DATA / "toy.fasta").exists():
        samples["toy"] = {
            "key": "toy",
            "id": "Toy Example",
            "mode": "simulated",
            "category": "other",
            "warning": "",
            "meta": "8-letter ACGTTGCA · k = 3 · 7 fixed fragments",
            "genome": "data/toy.fasta",
            "reads": "data/toy_fragments.txt",
            "fastqReady": True,
            "saved": None,
            "defaults": {"k": 3, "min": 2, "strands": 1},
        }

    # Fragments uploaded through the dashboard, graded against their own
    # answer genome if one was uploaded, else against Wuhan-Hu-1
    for up_id, up in uploads.items():
        answer = up.get("answer")
        samples[f"upload_{up_id}"] = {
            "key": f"upload_{up_id}",
            "id": up["name"],
            "mode": "real",
            "category": "upload",
            "warning": "Uploaded",
            "meta": (f"Your file · answer: {answer.name.split('_', 1)[-1]}" if answer
                     else "Your file · compared with SARS-CoV-2 Wuhan-Hu-1"),
            "genome": str(answer) if answer else "data/sars_cov2.fasta",
            "reads": str(up["reads"]),
            "fastqReady": True,
            "saved": None,
            "defaults": {"k": 31, "min": 0, "strands": 2},
        }
    return samples


# ===================== PARSE ASSEMBLER OUTPUT =====================

def grab(pattern, text, cast=str, default=None):
    m = re.search(pattern, text)
    return cast(m.group(1)) if m else default


def floor2(x):
    """Two decimals, but never shows 100.00 unless it really is 100%."""
    x = float(x)
    s = f"{x:.2f}"
    return "99.99" if s == "100.00" and x < 100 else s


def parse_output(text):
    """Turn the assembler's printed report into the dashboard's data shape."""
    # split into stages
    sections = {}
    for m in re.finditer(r"=== Stage (\d): ([^\n]*?) ===\n(.*?)(?=\n=== Stage|\nTotal time|\Z)",
                         text, re.S):
        sections[int(m.group(1))] = (m.group(2), m.group(3))

    stages = []
    for n in range(1, 8):
        title, body = sections.get(n, ("", ""))
        name = STAGE_NAMES[n]
        if n == 2 and title.startswith("Make"):
            name = "Make fragments"
        t = grab(r"Time\s+: ([\d.]+) s", body, str, "0.000")
        stages.append({"num": f"{n:02d}", "name": name, "time": f"{t} s", "title": title})

    s1 = sections.get(1, ("", ""))[1]
    s2 = sections.get(2, ("", ""))[1]
    s3 = sections.get(3, ("", ""))[1]
    s4 = sections.get(4, ("", ""))[1]
    s5 = sections.get(5, ("", ""))[1]
    s6 = sections.get(6, ("", ""))[1]
    s7 = sections.get(7, ("", ""))[1]

    ref_len = grab(r"Length\s+: (\d+) letters", s1, int, 0)
    n_reads = grab(r"Fragments\s+: (\d+)", s2, int, 0)
    coverage = grab(r"about (\d+)x coverage", s2, int, 0)
    seed = grab(r"Seed\s+: (\d+)", s2, int)
    k = grab(r"Cut fragments into (\d+)-letter", text, int, 31)

    # histogram of chunk counts
    threshold = grab(r"Threshold\s+: (\d+)", s4, int, 0)
    histogram = []
    for m in re.finditer(r"N =\s*(\d+)(\+?)\s*: (\d+)", s3):
        c, plus, count = int(m.group(1)), m.group(2), int(m.group(3))
        histogram.append({
            "label": f"N = {c}{plus}",
            "count": count,
            "kept": c >= threshold if not plus else True,
        })

    distinct = grab(r"Different chunks : (\d+)", s3, int, 0)
    kept = grab(r"Kept\s+: (\d+)", s4, int, 0)
    removed = grab(r"Removed\s+: (\d+)", s4, int, 0)
    typical = grab(r"Typical count of a real chunk : (\d+)", s4, int, 0)
    auto_min = "automatic" in s4

    graph = {
        "nodes": fnum(grab(r"Nodes \(\d+-letter pieces\) : (\d+)", s5, int, 0)),
        "edges": fnum(grab(r"Edges \(chunks x 2\)\s+: (\d+)", s5, int, 0)),
        "start": fnum(grab(r"Start-like nodes \(out > in\) : (\d+)", s5, int, 0)),
        "end": fnum(grab(r"End-like nodes\s+\(in > out\) : (\d+)", s5, int, 0)),
        "branching": fnum(grab(r"Branching nodes\s+\(out > 1\)\s+: (\d+)", s5, int, 0)),
    }

    n_contigs = grab(r"Contigs\s+: (\d+)", s6, int, 0)
    longest = grab(r"Longest\s+: (\d+)", s6, int, 0)
    total_len = grab(r"Total length\s+: (\d+)", s6, int, 0)
    n50 = grab(r"N50\s+: (\d+)", s6, int, 0)

    rec = re.search(r"genome fraction\) : ([\d.]+)%\s+\((\d+) of (\d+) letters\)", s7)
    ide = re.search(r"\(identity\)\s+: ([\d.]+)%\s+\((\d+) differences in (\d+) letters\)", s7)
    unknown_n = grab(r"Unknown \(N\) letters in genome\s+: (\d+)", s7, int, 0)
    flipped = grab(r"Contigs on the other strand\s+: (\d+)", s7, int, 0)
    unplaced = grab(r"Contigs not found in genome\s+: (\d+)", s7, int, 0)

    snp_count = grab(r"Single-letter differences\s+: (\d+)", s7, int, 0)
    snps = []
    snp_block = re.search(r"Single-letter differences[^\n]*\n((?:   [^\n]*\n?)+)", s7)
    if snp_block:
        snps = re.findall(r"\d+:[ACGTN]>[ACGTN]", snp_block.group(1))

    gaps = [{"start": int(a), "end": int(b), "len": int(c)}
            for a, b, c in re.findall(r"Missing stretch\s+: positions (\d+)-(\d+) \((\d+) letters\)", s7)]
    gaps_more = grab(r"\.\.\. and (\d+) more missing stretches", s7, int, 0)

    total_time = grab(r"Total time: ([\d.]+) s", text, str, "0")

    return {
        "reads": fnum(n_reads),
        "readsRaw": n_reads,
        "coverage": f"{coverage}x",
        "seed": seed,
        "k": k,
        "minCount": threshold,
        "autoMin": auto_min,
        "typicalCount": typical,
        "refLen": ref_len,
        "unknownN": unknown_n,
        "recovered": floor2(rec.group(1)) if rec else "0.00",
        "recoveredSub": f"{fnum(rec.group(2))} of {fnum(rec.group(3))} bp" if rec else "",
        "identity": floor2(ide.group(1)) if ide else "0.00",
        "identityExact": ide.group(1) if ide else "0",
        "identitySub": f"{fnum(ide.group(2))} diffs in {fnum(ide.group(3))} bp" if ide else "",
        "contigsCount": n_contigs,
        "longest": fnum(longest),
        "totalLength": fnum(total_len),
        "n50": fnum(n50),
        "flipped": flipped,
        "unplaced": unplaced,
        "runtime": f"{float(total_time):.2f}",
        "runtimeExact": total_time,
        "distinctKmers": fnum(distinct),
        "keptKmers": fnum(kept),
        "removedKmers": fnum(removed),
        "graph": graph,
        "stages": stages,
        "histogram": histogram,
        "snps": snps,
        "snpCount": snp_count,
        "gaps": gaps,
        "gapsMore": gaps_more,
        "consoleLog": text.strip("\n"),
    }


def read_contigs(path):
    """Contigs from a FASTA file, longest first (as the assembler writes them)."""
    contigs, name, seq = [], None, []
    if not path or not Path(path).exists():
        return contigs
    with open(path, "r", errors="replace") as f:
        for line in f:
            line = line.strip()
            if line.startswith(">"):
                if name is not None:
                    contigs.append((name, "".join(seq)))
                name, seq = line[1:], []
            elif line:
                seq.append(line)
    if name is not None:
        contigs.append((name, "".join(seq)))
    out = []
    for i, (_, s) in enumerate(contigs[:PREVIEW_CONTIGS]):
        out.append({"name": f"Contig {i + 1}", "len": len(s), "seq": s[:PREVIEW_LETTERS]})
    return out


# ===================== RUNNING THE ASSEMBLER =====================

def ensure_fastq(run_id):
    """Download a real sample from ENA the first time it is used (get_sample.sh)."""
    with download_locks_guard:
        lock = download_locks.setdefault(run_id, threading.Lock())
    with lock:
        path = fastq_path(run_id)
        if path is None:
            print(f"Downloading {run_id} from ENA (first use only) ...")
            proc = subprocess.run(["bash", "get_sample.sh", run_id], cwd=ROOT,
                                  capture_output=True, text=True)
            path = fastq_path(run_id)
            if path is None:
                raise RuntimeError(f"Could not download {run_id}:\n{proc.stdout}{proc.stderr}")
        # Like demo.sh: run from a copy in the Linux file system (much faster in WSL)
        if path.parent != CACHE and str(ROOT).startswith("/mnt/"):
            CACHE.mkdir(exist_ok=True)
            cached = CACHE / path.name
            if not cached.exists() or cached.stat().st_size != path.stat().st_size:
                shutil.copy2(path, cached)
            path = cached
        return path


def cleanup_runs():
    if not RUNS.exists():
        return
    runs = sorted((p for p in RUNS.iterdir() if p.is_dir()), key=lambda p: p.stat().st_mtime)
    for old in runs[:-KEEP_RUNS]:
        shutil.rmtree(old, ignore_errors=True)


def clamp(v, lo, hi, cast):
    return max(lo, min(hi, cast(v)))


def prepare_run(sample, params):
    """Work out the command line for one run and create its folder."""
    d = sample["defaults"]
    k = clamp(params.get("k", d["k"]), 2, 31, int)
    min_count = clamp(params.get("min", d["min"]) or 0, 0, 100000, int)
    strands = 1 if int(params.get("strands", d["strands"])) == 1 else 2

    args = [str(ASSEMBLER), str(ROOT / sample["genome"]), "-k", str(k),
            "-strands", str(strands)]
    if min_count:
        args += ["-min", str(min_count)]

    reads_path = None
    if sample["mode"] == "real" and sample["category"] != "upload":
        reads_path = ensure_fastq(sample["key"])
    elif sample.get("reads"):
        reads_path = Path(sample["reads"])
        if not reads_path.is_absolute():
            reads_path = ROOT / reads_path

    if reads_path:
        args += ["-reads", str(reads_path)]
    else:
        args += ["-len", str(clamp(params.get("len", d["len"]), k + 1, 100000, int)),
                 "-cov", str(clamp(params.get("cov", d["cov"]), 0.5, 2000, float)),
                 "-err", str(clamp(params.get("err", d["err"]), 0, 0.5, float)),
                 "-seed", str(clamp(params.get("seed", d["seed"]) or 0, 0, 4294967295, int))]

    run_id = time.strftime("%Y%m%d-%H%M%S-") + uuid.uuid4().hex[:6]
    work = RUNS / run_id
    work.mkdir(parents=True)
    shown = "./assembler " + " ".join(
        a.replace(str(ROOT) + "/", "").replace(str(ROOT) + "\\", "") for a in args[1:])
    args += ["-graph", "graph.tsv"]          # compacted graph for the graph view
    return {"args": args, "work": work, "run_id": run_id, "reads": reads_path,
            "k": k, "command": shown, "started": time.time()}


def finish_run(job, sample, output):
    """Turn a finished run's output and files into the dashboard's result."""
    result = parse_output(output)
    work = job["work"]
    result["contigs"] = read_contigs(work / "contigs.fasta")
    result["downloadUrl"] = f"/api/contigs/{job['run_id']}"
    result["source"] = "live"
    result["wallTime"] = round(time.time() - job["started"], 2)
    result["command"] = job["command"]
    result["realGraph"] = load_graph(work / "graph.tsv", ROOT / sample["genome"], job["k"])
    frag_file = work / "fragments.txt"
    if job["reads"]:
        result["rawFastq"] = head_lines(job["reads"], 12)
        result["rawFastqName"] = Path(job["reads"]).name
    elif frag_file.exists():
        result["rawFastq"] = head_lines(frag_file, 12)
        result["rawFastqName"] = "fragments.txt (simulated, one per line)"
    cleanup_runs()
    return result


def run_assembler(sample, params):
    """Run ./assembler for one sample with the given settings; return the result."""
    job = prepare_run(sample, params)
    proc = subprocess.run(job["args"], cwd=job["work"], capture_output=True, text=True,
                          timeout=900)
    if proc.returncode != 0:
        raise RuntimeError((proc.stderr or proc.stdout or "assembler failed").strip())
    return finish_run(job, sample, proc.stdout)


def stream_assembler(sample, params, emit):
    """Like run_assembler, but calls emit() with every output line as it is printed."""
    job = prepare_run(sample, params)
    emit({"type": "start", "command": job["command"]})
    proc = subprocess.Popen(job["args"], cwd=job["work"], stdout=subprocess.PIPE,
                            stderr=subprocess.STDOUT, text=True, bufsize=1)
    lines = []
    for line in proc.stdout:
        lines.append(line)
        emit({"type": "line", "text": line.rstrip("\n")})
    if proc.wait() != 0:
        raise RuntimeError("".join(lines[-5:]).strip() or "assembler failed")
    return finish_run(job, sample, "".join(lines))


# ===================== GRAPH VIEW =====================

COMPLEMENT = str.maketrans("ACGTN", "TGCAN")


def read_genome(path):
    """Letters of the first FASTA record, upper case."""
    letters = []
    with open(path, "r", errors="replace") as f:
        for line in f:
            if line.startswith(">"):
                if letters:
                    break
                continue
            letters.append(line.strip().upper())
    return "".join(letters)


def load_graph(path, genome_path, k):
    """The compacted graph written by -graph, with each unitig placed on the
    reference genome (for drawing it under its genome position). Sends up to
    GRAPH_BARS unitigs found in the genome and GRAPH_ERRORS that are not,
    longest first; the totals count all of them."""
    if not path.exists():
        return None
    unitigs = []
    with open(path, "r") as f:
        for line in f:
            parts = line.rstrip("\n").split("\t")
            if len(parts) == 5:
                unitigs.append((int(parts[1]), parts[2], parts[3], parts[4]))
    unitigs.sort(key=lambda u: -u[0])

    genome = read_genome(genome_path)
    index = {}
    for i in range(len(genome) - k + 1):
        word = genome[i:i + k]
        if "N" not in word:
            index.setdefault(word, i)

    def place(seq):
        for j in range(len(seq) - k + 1):
            p = index.get(seq[j:j + k])
            if p is not None:
                return p - j
        return None

    found, errors = [], []
    for length, a, b, seq in unitigs:
        pos, flip = place(seq), False
        if pos is None:
            pos, flip = place(seq.translate(COMPLEMENT)[::-1]), True
        piece = {"len": length, "a": a, "b": b, "seq": seq[:60],
                 "flip": flip and pos is not None, "start": None, "end": None}
        if pos is not None:
            piece["start"] = max(0, pos)
            piece["end"] = min(len(genome), piece["start"] + length)
            found.append(piece)
        else:
            errors.append(piece)
    pieces = found[:GRAPH_BARS] + errors[:GRAPH_ERRORS]
    return {
        "total": len(unitigs),
        "foundTotal": len(found),
        "errorTotal": len(errors),
        "shown": len(pieces),
        "inGenome": min(len(found), GRAPH_BARS),
        "long": sum(1 for u in unitigs if u[0] >= 1000),
        "genomeLen": len(genome),
        "pieces": pieces,
    }


def preview_info(sample):
    """A sample's input files for the Samples page, without any results."""
    info = {"key": sample["key"], "id": sample["id"], "meta": sample["meta"],
            "fastqReady": sample["fastqReady"]}
    ref = ROOT / sample["genome"]
    info["rawFasta"] = head_lines(ref, 6)
    info["rawFastaName"] = ref.name
    if sample["mode"] == "real" and sample["category"] != "upload":
        fq = fastq_path(sample["key"])
        if fq:
            info["rawFastq"], info["rawFastqName"] = head_lines(fq, 12), fq.name
        else:
            info["rawFastq"] = ("# The fragments of this sample are downloaded from ENA\n"
                                "# (60-100 MB) the first time you press Run assembly.")
            info["rawFastqName"] = f"{sample['key']}.fastq (not downloaded yet)"
    elif sample.get("reads"):
        reads = Path(sample["reads"])
        reads = reads if reads.is_absolute() else ROOT / reads
        info["rawFastq"], info["rawFastqName"] = head_lines(reads, 12), reads.name
    else:
        info["rawFastq"] = ("# Simulated sample: the fake sequencing machine cuts this genome\n"
                            "# into random fragments (with typos) when you press Run assembly.")
        info["rawFastqName"] = "fragments (made at run time)"
    return info


def default_result(sample):
    """What to show when a sample is first opened."""
    run_id = sample["key"]
    saved = RESULTS / f"{run_id}_vs_consensus.txt"
    if sample["mode"] == "real" and saved.exists():
        result = parse_output(read_text(saved))
        contigs_file = REAL / f"{run_id}.contigs.fasta"
        result["contigs"] = read_contigs(contigs_file)
        result["downloadUrl"] = f"/api/contigs/saved-{run_id}" if contigs_file.exists() else None
        result["source"] = "saved"
        result["savedFile"] = str(saved.relative_to(ROOT))
        result["command"] = (f"./assembler data/real/{run_id}.consensus.fasta "
                             f"-reads {run_id}.fastq")
        fq = fastq_path(run_id)
        if fq:
            result["rawFastq"] = head_lines(fq, 12)
            result["rawFastqName"] = fq.name
        else:
            frags = re.findall(r"Fragment \d\s+: (\S+)", result["consoleLog"])
            result["rawFastq"] = ("# Fragments not downloaded yet; they download (60-100 MB)\n"
                                  "# the first time you press Run assembly.\n"
                                  "# First fragments, from the saved run:\n" + "\n".join(frags))
            result["rawFastqName"] = f"{run_id}.fastq (not downloaded)"
    else:
        result = run_assembler(sample, {})
    return result


def attach_sample_info(sample, result):
    result.update({
        "key": sample["key"], "id": sample["id"], "mode": sample["mode"],
        "category": sample["category"], "warning": sample["warning"],
        "meta": sample["meta"], "fastqReady": fastq_path(sample["key"]) is not None
        if sample["mode"] == "real" and sample["category"] != "upload" else True,
    })
    ref = ROOT / sample["genome"]
    result["rawFasta"] = head_lines(ref, 6)
    result["rawFastaName"] = ref.name
    return result


# ===================== HTTP =====================

class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=str(WEB), **kw)

    def log_message(self, fmt, *args):
        if "/api/" in str(args[0] if args else ""):
            sys.stderr.write("  %s\n" % (fmt % args))

    def send_json(self, obj, status=200):
        body = json.dumps(obj).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def end_headers(self):
        # always serve the newest web files
        if not self.path.startswith("/api/"):
            self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def do_GET(self):
        url = urlparse(self.path)
        try:
            if url.path == "/api/samples":
                return self.send_json({"samples": list(catalog().values())})
            if url.path.startswith("/api/sample/"):
                key = url.path.rsplit("/", 1)[1]
                sample = catalog().get(key)
                if not sample:
                    return self.send_json({"error": f"Unknown sample {key}"}, 404)
                return self.send_json(attach_sample_info(sample, default_result(sample)))
            if url.path.startswith("/api/preview/"):
                key = url.path.rsplit("/", 1)[1]
                sample = catalog().get(key)
                if not sample:
                    return self.send_json({"error": f"Unknown sample {key}"}, 404)
                return self.send_json(preview_info(sample))
            if url.path.startswith("/api/contigs/"):
                return self.send_contigs(url.path.rsplit("/", 1)[1])
        except Exception as e:  # report errors to the page instead of hanging
            return self.send_json({"error": str(e)}, 500)
        return super().do_GET()

    def send_contigs(self, run_id):
        if run_id.startswith("saved-"):
            sid = run_id[len("saved-"):]
            path = REAL / f"{sid}.contigs.fasta" if SAMPLE_ID.match(sid) else None
            name = f"{sid}_contigs.fasta"
        else:
            path = RUNS / run_id / "contigs.fasta" if re.match(r"^[\w-]+$", run_id) else None
            name = f"contigs_{run_id}.fasta"
        if not path or not path.exists():
            return self.send_json({"error": "Contigs not found (old runs are deleted)"}, 404)
        data = path.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", "text/plain")
        self.send_header("Content-Disposition", f'attachment; filename="{name}"')
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_POST(self):
        url = urlparse(self.path)
        try:
            if url.path == "/api/run":
                length = int(self.headers.get("Content-Length", 0))
                params = json.loads(self.rfile.read(length) or b"{}")
                sample = catalog().get(params.get("key", ""))
                if not sample:
                    return self.send_json({"error": "Unknown sample"}, 404)
                result = run_assembler(sample, params)
                return self.send_json(attach_sample_info(sample, result))
            if url.path == "/api/run-stream":
                length = int(self.headers.get("Content-Length", 0))
                params = json.loads(self.rfile.read(length) or b"{}")
                sample = catalog().get(params.get("key", ""))
                if not sample:
                    return self.send_json({"error": "Unknown sample"}, 404)
                return self.stream_run(sample, params)
            if url.path == "/api/download":
                length = int(self.headers.get("Content-Length", 0))
                params = json.loads(self.rfile.read(length) or b"{}")
                sample = catalog().get(params.get("key", ""))
                if not sample or sample["mode"] != "real" or sample["category"] == "upload":
                    return self.send_json({"error": "Not a downloadable sample"}, 400)
                ensure_fastq(sample["key"])
                return self.send_json({"key": sample["key"], "fastqReady": True})
            if url.path == "/api/upload":
                return self.handle_upload(url)
        except Exception as e:
            return self.send_json({"error": str(e)}, 500)
        return self.send_json({"error": "Not found"}, 404)

    def stream_run(self, sample, params):
        """Newline-delimited JSON: start, one 'line' per output line, then
        'result' (or 'error'). The connection closes when the run is done."""
        self.send_response(200)
        self.send_header("Content-Type", "application/x-ndjson")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()

        def emit(obj):
            self.wfile.write((json.dumps(obj) + "\n").encode())
            self.wfile.flush()

        try:
            result = stream_assembler(sample, params, emit)
            emit({"type": "result", "result": attach_sample_info(sample, result)})
        except (BrokenPipeError, ConnectionResetError):
            pass                                   # the page was closed mid-run
        except Exception as e:
            try:
                emit({"type": "error", "message": str(e)})
            except OSError:
                pass

    def handle_upload(self, url):
        q = parse_qs(url.query)
        name = q.get("name", ["fragments.fastq"])[0]
        name = re.sub(r"[^\w.\-]", "_", Path(name).name)[:80] or "fragments.fastq"
        length = int(self.headers.get("Content-Length", 0))
        if length <= 0:
            return self.send_json({"error": "Empty file"}, 400)

        key = q.get("key", [""])[0]            # set: this file is the answer genome
        if key:
            up_id = key[len("upload_"):]
            if up_id not in uploads:
                return self.send_json({"error": "Upload the fragments first"}, 400)
        else:
            up_id = uuid.uuid4().hex[:8]
        folder = UPLOADS / up_id
        folder.mkdir(parents=True, exist_ok=True)

        # save the upload, unpacking .gz on the way (the assembler reads plain text)
        raw = folder / ("incoming.gz" if name.endswith(".gz") else "incoming")
        remaining = length
        with open(raw, "wb") as f:
            while remaining > 0:
                chunk = self.rfile.read(min(1 << 20, remaining))
                if not chunk:
                    break
                f.write(chunk)
                remaining -= len(chunk)
        plain_name = name[:-3] if name.endswith(".gz") else name
        path = folder / (("answer_" if key else "reads_") + plain_name)
        if raw.suffix == ".gz":
            try:
                with gzip.open(raw, "rb") as src, open(path, "wb") as dst:
                    shutil.copyfileobj(src, dst, 1 << 20)
            except OSError:
                raw.unlink()
                path.unlink(missing_ok=True)
                return self.send_json({"error": f"{name} is not a valid .gz file"}, 400)
            raw.unlink()
        else:
            raw.replace(path)

        if key:
            with open(path, "r", errors="replace") as f:
                if not f.readline().startswith(">"):
                    path.unlink()
                    return self.send_json({"error": f"{name} is not a FASTA genome (must start with '>')"}, 400)
            uploads[up_id]["answer"] = path
        else:
            uploads[up_id] = {"reads": path, "answer": None, "name": plain_name}
        (folder / "meta.json").write_text(json.dumps({"name": uploads[up_id]["name"]}))
        return self.send_json({"key": f"upload_{up_id}", "name": plain_name,
                               "preview": head_lines(path, 12)})


def main():
    port = int(os.environ.get("PORT", sys.argv[1] if len(sys.argv) > 1 else 8000))
    build_assembler()
    # uploads from earlier sessions stay available
    if UPLOADS.exists():
        for folder in UPLOADS.iterdir():
            reads = list(folder.glob("reads_*")) if folder.is_dir() else []
            if not reads:
                continue
            answers = list(folder.glob("answer_*"))
            uploads[folder.name] = {"reads": reads[0], "answer": answers[0] if answers else None,
                                    "name": reads[0].name[len("reads_"):]}
    server = ThreadingHTTPServer(("0.0.0.0", port), Handler)
    print(f"Virus Genome Assembler dashboard: http://localhost:{port}")
    print("Press Ctrl+C to stop.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")


if __name__ == "__main__":
    main()
