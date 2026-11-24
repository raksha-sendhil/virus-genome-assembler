# Virus Genome Assembler: The Complete Guide

**Who this is for:** someone who knows basic programming and basic data
structures and algorithms, and knows **nothing** about biology or DNA. After
reading this you should be able to present the project, run the demo and
answer questions about any part of it.

**How to read it:**
- **Part 1 (TL;DR)**, about 10 minutes. The whole project in plain words.
  Enough to present.
- **Part 2 (In detail)**, about 40 minutes. Every idea, data structure and
  algorithm, with a worked example and the real output explained line by line.
- **Part 3 (The code, line by line)**. A walk through `assembler.c` from top
  to bottom, plus the two demo scripts.
- **Part 4**: likely questions with answers, and a glossary.

---

## Contents

- [Part 1: TL;DR](#part-1-tldr)
- [Part 2: In detail](#part-2-in-detail)
  - [2.1 The only biology you need](#21-the-only-biology-you-need)
  - [2.2 The data: where it comes from and what it looks like](#22-the-data-where-it-comes-from-and-what-it-looks-like)
  - [2.3 The pipeline at a glance](#23-the-pipeline-at-a-glance)
  - [2.4 Why we cut fragments into chunks (k-mers)](#24-why-we-cut-fragments-into-chunks-k-mers)
  - [2.5 Storing chunks as numbers (2-bit encoding)](#25-storing-chunks-as-numbers-2-bit-encoding)
  - [2.6 The two strands problem (mirrors)](#26-the-two-strands-problem-mirrors)
  - [2.7 Counting chunks: the hash table](#27-counting-chunks-the-hash-table)
  - [2.8 Removing typos: the histogram and the threshold](#28-removing-typos-the-histogram-and-the-threshold)
  - [2.9 The de Bruijn graph](#29-the-de-bruijn-graph)
  - [2.10 Walking the graph: Eulerian path and Hierholzer's algorithm](#210-walking-the-graph-eulerian-path-and-hierholzers-algorithm)
  - [2.11 Turning the walk back into letters (contigs)](#211-turning-the-walk-back-into-letters-contigs)
  - [2.12 Scoring the result](#212-scoring-the-result)
  - [2.13 Full worked example: the toy genome](#213-full-worked-example-the-toy-genome)
  - [2.14 Reading the real output, stage by stage](#214-reading-the-real-output-stage-by-stage)
  - [2.15 All results](#215-all-results)
  - [2.16 Why it isn't 100% and isn't one piece](#216-why-it-isnt-100-and-isnt-one-piece)
  - [2.17 Simulation mode and other viruses](#217-simulation-mode-and-other-viruses)
  - [2.18 Speed](#218-speed)
- [Part 3: The code, line by line](#part-3-the-code-line-by-line)
- [Part 4: Questions and glossary](#part-4-questions-and-glossary)

---

# Part 1: TL;DR

### What the app does, in one sentence
It takes **hundreds of thousands of tiny, scrambled, slightly wrong pieces of a
virus's DNA** and puts them back together into the virus's full genome, like
solving a jigsaw puzzle without the picture on the box. Then it checks how well
it did against the official answer.

### Why that is a real problem
A virus's genome is its instruction manual, written as one long string of four
letters: **A, C, G, T**. The COVID virus (SARS-CoV-2) has about **30,000
letters**.

No machine can read 30,000 letters in one go. A **DNA sequencing machine**
reads only short random pieces, about 100–150 letters each. It reads them
**hundreds of times over**, in **random order**, with **occasional typos**, and
about half of them **backwards** (because DNA has two strands, explained in
2.1). Scientists get a file of a few hundred thousand of these pieces and have
to rebuild the genome from them. That rebuilding step is called **genome
assembly**, and it's what our program does.

### The input
1. **The fragments.** A file of real fragments from a real sequencing machine.
   - Each of our samples has 137,000–267,000 fragments, 50–97 MB of text.
   - File type: **FASTQ**. Each fragment takes 4 lines: a name, the letters, a
     `+`, and a quality line. We only use the letters.
   - Where: `data/real/<ID>.fastq`, for example `data/real/ERR4204296.fastq`.
2. **The answer.** That same patient's **official genome**, as worked out by
   the professional UK scientists.
   - File type: **FASTA**, which is one `>` name line followed by the letters.
   - Where: `data/real/<ID>.consensus.fasta`.
   - **The assembler never looks at the answer while rebuilding.** It's only
     used at the very end, to grade the result.

### Where the data comes from
- **ENA (European Nucleotide Archive)**: a free, public, official science
  archive in the UK (run by EMBL-EBI). Scientists must publish their raw
  sequencing data there. Website: https://www.ebi.ac.uk/ena
- The data was uploaded by **COG-UK** (COVID-19 Genomics UK Consortium), the
  UK's national project that read the genomes of about 3 million COVID samples
  from patients during the pandemic.
- Our samples are swabs from **UK patients in March–April 2020**.
- For every sample, COG-UK uploaded both the **raw fragments** and their
  **finished genome**. That pairing is what lets us test ourselves: we rebuild
  the genome from the raw fragments, and compare with what the professionals
  got.
- Every sample has an ID like **ERR4204296**. Our script `get_sample.sh` can
  download any such sample straight from ENA. We already downloaded 9.

### What we do to the data (the pipeline)
1. **Read the fragments** from the file.
2. **Cut every fragment into overlapping 31-letter chunks** (called
   **k-mers**). A 100-letter fragment gives 70 chunks.
3. **Count how many times each chunk appears**, using a **hash table**.
4. **Throw away rare chunks.** A real chunk of the genome shows up hundreds of
   times, because the genome was read hundreds of times. A chunk with a typo in
   it shows up only once or a few times. So rare chunks are typos.
5. **Build a graph** (a **de Bruijn graph**). Each chunk becomes an **edge**
   from its first 30 letters to its last 30 letters. Two chunks that overlap by
   30 letters are automatically connected.
6. **Walk through the graph using every edge once** (an **Eulerian path**,
   found with **Hierholzer's algorithm**). Following the edges in order spells
   out the genome.
7. **Write out the rebuilt pieces** (called **contigs**) into `contigs.fasta`.

### The output
- **Contigs:** the rebuilt stretches of genome, saved in `contigs.fasta` (and
  copied to `data/real/<ID>.contigs.fasta` by the demo). On a good sample we
  get the 30,000-letter genome back in about **14–21 pieces**, the longest
  about 9,000 letters.
- **A report in the terminal**, in 7 stages, with statistics for each step and
  the final score.

### How we score it
We compare our contigs with the official genome:

| Score | Question it answers | Good sample |
|---|---|---|
| **Genome recovered** (genome fraction) | What percent of the official genome is covered by our pieces? | **99.97%** |
| **Letters correct** (identity) | Of the letters we output, what percent are right? Measured with **edit distance** (dynamic programming) | **99.87%** |
| **Contigs** | How many pieces did it come back in? Fewer is better | 17 |
| **Longest contig / N50** | How long are the pieces? Longer is better | 9,417 / 7,540 |

### Results on all 9 real samples

| Sample | Lab method | Genome recovered | Letters correct | Pieces |
|---|---|---|---|---|
| ERR4204296 | capture | **99.97%** | 99.87% | 17 |
| ERR4204399 | capture | **99.96%** | 99.86% | 21 |
| ERR4206536 | capture | **99.93%** | 99.94% | 14 |
| ERR4205832 | capture | 99.10% | 99.77% | 71 |
| ERR4205909 | capture | 97.74% | 99.77% | 97 |
| ERR4206015 | capture | 96.77% | 99.81% | 94 |
| ERR4240137 | amplicon | 98.48% | **100%** | 29 |
| ERR4240230 | amplicon | 98.25% | 99.99% | 14 |
| ERR4239992 | amplicon | 94.40% | 99.99% | 39 |

**In one line:** from nothing but scrambled real fragments, the program
recovers 94–99.97% of the genome, and 99.77–100% of the letters it writes are
correct. It takes about 2 seconds per sample.

### How it can be this good when it's "just" a student project
- The **algorithm** (de Bruijn graph plus Eulerian path) is the same idea the
  real professional tools use (Velvet, SPAdes and others). We didn't invent a
  shortcut; we implemented the standard method.
- Virus genomes are **small** (30,000 letters; a human genome is 3 billion)
  and the data is **very deep** (each letter read about 700 times). That makes
  the problem much easier than assembling, say, a human.
- What professional tools add on top, and we skip: repairing the graph,
  handling uneven coverage, using quality scores, handling repeats. That's why
  we get 14–97 pieces instead of 1 (see 2.16).

### Files in the project

| File | What it is |
|---|---|
| `assembler.c` | **The whole program**, one C file, 964 lines (about 270 of them are the actual algorithm) |
| `demo.sh` | The **demo**: a menu to pick a sample, then it shows the input, runs the program and shows the score |
| `get_sample.sh` | Downloads any sample from ENA by its ID |
| `data/real/` | The 9 real samples: `.fastq` fragments, `.consensus.fasta` answer, `.info` method and date, `.contigs.fasta` our output |
| `data/sars_cov2.fasta` | The original 2020 Wuhan COVID genome (NCBI reference) |
| `data/toy.fasta`, `data/toy_fragments.txt` | An 8-letter toy example for explaining on a whiteboard |
| `data/other/` | Genomes of 6 other viruses (phiX174, hepatitis B, HIV-1, dengue, Ebola, mpox) |
| `results/` | Saved outputs of all runs |
| `README.md`, `EXPLANATION.md` | Shorter overview and the original long explanation |

---

# Part 2: In detail

## 2.1 The only biology you need

1. **DNA is a string over 4 letters: A, C, G, T.** (Each letter is called a
   *base*.) The COVID virus genome is 29,903 letters. Strictly speaking it's
   RNA, not DNA, but the lab converts it to DNA before reading, so for us it's
   just a string.
2. **A sequencing machine can't read the whole string.** It reads millions of
   **short random substrings** called **reads** or **fragments**, about
   100–150 letters each.
3. **Coverage:** each position of the genome is covered by many overlapping
   fragments. If the total number of letters in all fragments is 730 times the
   genome length, that's "730× coverage". This is what makes rebuilding
   possible: overlaps are how we know which piece comes next.
4. **Typos:** the machine misreads roughly 1 letter in 100 to 1,000.
5. **Two strands:** DNA is a double helix, two strings stuck together. Where
   one has A the other has T, and where one has C the other has G. The second
   string runs in the **opposite direction**. The machine might read a
   fragment from either string. So a fragment can come out **reversed with each
   letter swapped** (A↔T, C↔G). This is called the **reverse complement**; in
   this guide we also call it the **mirror**.

   Example: the mirror of `AACG` is: reverse it → `GCAA`, swap letters →
   `CGTT`.

That's all the biology. Everything else is computer science.

## 2.2 The data: where it comes from and what it looks like

### The archive and its IDs
**ENA** organises data in layers. The first letters of an ID tell you the
layer:

| ID starts with | Layer | Ours (sample 1) |
|---|---|---|
| `PRJEB` | Project | PRJEB37886 = COG-UK, about 2.7 million runs |
| `SAMEA` | Sample (one patient swab) | SAMEA6915966 |
| `ERR` | **Run**: one session on the machine, with the fragment files. **This is the ID we use** | ERR4204296 |
| `ERZ` | Analysis: results such as the official genome | ERZ22099892 |

**ERR** = **E**uropean archive, **R**ead archive, **R**un. (US runs start
with SRR, Japanese ones with DRR.)

You can see any sample in a browser:
`https://www.ebi.ac.uk/ena/browser/view/ERR4204296`. We checked that the files
our script downloads are byte-for-byte identical to the ones on that page (same
md5 fingerprint).

### The machine
All our samples were read by **Illumina** machines (NextSeq 550 and MiSeq).
Illumina is the biggest maker of sequencing machines. Its machines produce
**millions of short, very accurate reads** (typos well under 1%). Our method
relies on short accurate reads. Machines from Oxford Nanopore produce long reads
with many more typos, and our method would not work well on those.

### Two lab methods
COVID samples contain very little virus, so the lab first boosts the virus DNA:
- **Capture:** probes fish out virus DNA. Coverage across the genome is fairly
  **even**. Our best results are capture samples.
- **Amplicon:** the genome is copied in about 100 overlapping pieces with a
  chemical copying reaction (PCR). Some pieces copy much better than others,
  so coverage is very **uneven**. This causes our main weakness (2.16).

### What a FASTQ file looks like
```
@ERR4204296.1 NB552083:27:HNMTWBGXF:1:12206:18185:9685/1   <- line 1: fragment name (machine ID, position on the slide)
GTCAACGACAGTAATTAGTTATTAATTATACTG...                       <- line 2: the letters (the only part we use)
+                                                          <- line 3: separator
AAAAAEEEEEEEEEEEAEEEEEEAEEEEEEEEE...                       <- line 4: quality, one symbol per letter (we ignore it)
```
Then the next fragment starts. Sample ERR4204296 has **147,184** fragments,
between 52 and 151 letters long.

To look at it yourself (in WSL, inside the project folder):
```bash
head -8 data/real/ERR4204296.fastq                       # first 2 fragments, all 4 lines
awk 'NR % 4 == 2' data/real/ERR4204296.fastq | head -10  # just the letters of the first 10
echo $(( $(wc -l < data/real/ERR4204296.fastq) / 4 ))    # number of fragments: 147184
```

### What a FASTA file looks like
```
>COG-UK.PHEC-18982#b119e0de
NNNNNNNNNNNNNNCCTTCCCAGGTAACAAACCAACCAACTTTCGATCTCTTGTAGATCT...
```
One name line starting with `>`, then the letters. **N** means "unknown
letter": the official pipeline couldn't tell what was there (usually at the
very start and end). We don't score N positions.
```bash
head -3 data/real/ERR4204296.consensus.fasta
```

## 2.3 The pipeline at a glance

```
 FASTQ file (147,184 fragments)
        |
        v
 [Stage 2] load fragments                      array of strings
        |
        v
 [Stage 3] cut into 31-letter chunks, count    hash table: chunk -> count
        |                                       (1.49 million different chunks)
        v
 [Stage 4] drop chunks seen < threshold times  histogram -> automatic threshold
        |                                       (29,863 chunks kept)
        v
 [Stage 5] build de Bruijn graph               nodes = 30-letter pieces
        |                                       edges = 31-letter chunks
        v
 [Stage 6] Eulerian walk (Hierholzer)          stack; every edge used once
        |   + spell out contigs                -> contigs.fasta (17 pieces)
        v
 [Stage 7] compare with the official genome    hash index + edit distance DP
                                               -> genome recovered %, letters correct %
```
Stage 1 just loads the official genome so it's ready for Stage 7.

## 2.4 Why we cut fragments into chunks (k-mers)

This is the most common question, so it's worth understanding well: **"If
the goal is to put pieces together, why cut them even smaller?"**

The naive way: compare every fragment with every other fragment and look for
overlaps. With 150,000 fragments that's about 10¹⁰ pairs, each needing a slow
overlap check. Far too slow.

The trick: cut every fragment into **all of its overlapping substrings of
length k** (k = 31). These are called **k-mers**. Example with k = 3 and the
fragment `ACGTT`:
```
ACGTT
ACG
 CGT
  GTT
```
Why this helps:
1. **Every chunk has the same length.** So "do two pieces overlap?" becomes
   "is this exact 31-letter string in my table?", a **single hash lookup**,
   O(1).
2. **Overlaps become automatic.** Two chunks that overlap by 30 letters (like
   `ACG` and `CGT` overlap by `CG`) will end up connected in the graph without
   us ever comparing them directly.
3. **Duplicates merge.** The same stretch of genome is read about 700 times.
   As chunks, all 700 copies are the same key in the hash table, so 20 million
   chunk sightings collapse into about 30,000 real chunks.
4. **Counting finds typos** (2.8).

Nothing is lost by cutting, because chunks overlap by k−1 letters: the
fragment can be rebuilt from its chunks.

**Why k = 31?**
- **Too short** (say k = 15): many 15-letter strings appear in more than one
  place in the genome just by chance (repeats). Then the graph can't tell where
  to go. We tested this: with k = 15 only 77% of letters come out correct.
- **Too long**: a chunk needs all k letters correct, so longer chunks are more
  likely to contain a typo, and fragments shorter than k give no chunks at all.
- **31 is the largest odd number whose 2-bit code fits in a 64-bit integer**
  (31 × 2 = 62 bits, see 2.5). Odd k means a chunk can never be its own
  mirror, which keeps the strand logic simple. 31 is also a standard default
  in real tools.

## 2.5 Storing chunks as numbers (2-bit encoding)

Four letters need only **2 bits** each:

| Letter | Code |
|---|---|
| A | 00 (0) |
| C | 01 (1) |
| G | 10 (2) |
| T | 11 (3) |

A 31-letter chunk is 62 bits, so it fits in **one `uint64_t`**. Example:
`ACGT` = `00 01 10 11` = 27.

Why bother:
- **Memory:** 8 bytes per chunk instead of a 32-byte string.
- **Speed:** comparing and hashing one integer is much faster than a string.
- **Sliding is cheap (rolling update):** to move the window one letter right,
  shift left by 2 bits, OR in the new letter, and mask off the oldest letter.
  That's O(1) per letter instead of re-reading 31 letters.
  ```
  code = ((code << 2) | new_letter) & mask
  ```
- **The mirror is easy too:** the partner letter of code b is **3 − b**
  (A=0↔T=3, C=1↔G=2).

## 2.6 The two strands problem (mirrors)

About half of the real fragments are mirrors of the genome. If we ignored
this, a chunk and its mirror would look like two unrelated chunks, each with
half the count, and the graph would be split into two tangled halves.

The fix has two parts:
1. **Counting (canonical chunks):** a chunk and its mirror are the same piece of
   DNA, so we count them under **one shared name**. The rule: compute both
   numbers, and use **whichever is smaller**. That's called the **canonical**
   chunk. Both strands now add to the same counter.
2. **Graph (mirror edges):** each kept chunk is added to the graph **twice**:
   once as itself and once as its mirror. The graph then contains both strands
   of the genome as two parallel paths. The edges are numbered so that edge
   `2i` is a chunk and edge `2i+1` is its mirror, so **the mirror of edge e is
   always `e ^ 1`** (flip the last bit: 4↔5, 6↔7). When the walk uses an edge,
   it also marks its mirror as used, so each stretch of genome is spelled once,
   on one strand or the other.

Because of this, some contigs come out as the mirror of the genome. The scorer
tries both directions (2.12).

The toy example uses `-strands 1` to switch this off: with k = 3, many short
chunks happen to be each other's mirrors, which would confuse the tiny
example.

## 2.7 Counting chunks: the hash table

We need a map from **chunk (64-bit number) → count**. 20 million lookups have
to be fast, so we use a **hash table**. C has no built-in one, so the program
has its own, about 80 lines.

Design:
- **Three parallel arrays:** `keys[]` (the chunk), `vals[]` (the count),
  `used[]` (is this slot taken?).
- **Hash function:** multiply the key by a big constant
  (`0x9E3779B97F4A7C15`, based on the golden ratio; this is called Fibonacci
  hashing), mix the high bits into the low bits, then take the low bits as the
  slot number. Multiplying scrambles the bits, so similar chunks land in very
  different slots.
- **Capacity is always a power of 2,** so `h % cap` can be written as
  `h & (cap - 1)`, which is faster.
- **Collisions: open addressing with linear probing.** If the slot holds a
  different key, try the next slot, then the next, until you find the key or
  an empty slot.
- **Growing (rehashing):** we don't know in advance how many different chunks
  there will be (1.5 million in a real sample). When the table becomes half
  full, a new table twice as big is made and every key is re-inserted. Keeping
  it at most half full keeps probe chains short, so operations are O(1) on
  average.

The same hash table is reused three times:
1. chunk → **count** (Stage 3)
2. 30-letter piece → **node number** (Stage 5)
3. genome chunk → **position in the genome** (Stage 7)

## 2.8 Removing typos: the histogram and the threshold

After counting, we build a **histogram**: `hist[c]` = how many different chunks
were seen exactly `c` times. Real numbers from sample ERR4204296:

```
seen 1 time   : 1,127,315 chunks   <- almost all typos
seen 2 times  :   199,581
seen 3 times  :    74,744
...
seen 10 times :       573
seen 11+ times:    32,864          <- the real genome lives out here (around 572)
```

Why this shape: one typo in a fragment creates up to 31 brand-new chunks that
exist nowhere else, so typo chunks are very many but each is rare. Real chunks
are few (about 30,000, one per position of the genome) but each is seen
hundreds of times.

So there's a big pile at count 1 that falls away, and a second hump far to the
right. We pick a **threshold** between them and delete every chunk seen fewer
times than that.

**How the threshold is chosen automatically:**
1. **Typical count of a real chunk:** the weighted median of the counts,
   ignoring chunks seen once (those are nearly all typos). For ERR4204296 this
   is 572.
2. **The dip:** walk the histogram from count 1 upwards, and stop at the first
   count where the histogram starts rising again. That's the bottom of the
   valley between the typo pile and the real hump. Only search below twice the
   typical count.
3. **Safety floor:** with very deep data, the same typo can appear many times,
   so the threshold is at least **a tenth of the typical count**.
4. Threshold = the larger of the dip and the floor. For ERR4204296: **57**.

Result for ERR4204296: kept **29,863** chunks (the genome is 29,903 letters,
so that's almost exactly one chunk per position), removed 1,460,731.

You can override it with `-min N`.

## 2.9 The de Bruijn graph

**Idea:** each kept 31-letter chunk becomes an **edge**:
- from the node for its **first 30 letters** (prefix)
- to the node for its **last 30 letters** (suffix)

Small example with k = 3. The chunk `CGT` becomes an edge `CG → GT`.

Why this is clever: if chunk X is followed by chunk Y in the genome, X's last
30 letters are exactly Y's first 30 letters. So X's edge ends at the very node
where Y's edge starts. **Overlapping chunks connect automatically**, just by
naming nodes by their letters. No comparisons needed.

Toy genome `ACGTTGCA`, chunks of 3:
```
ACG     CGT     GTT     TTG     TGC     GCA
AC->CG  CG->GT  GT->TT  TT->TG  TG->GC  GC->CA

AC --> CG --> GT --> TT --> TG --> GC --> CA
```
Following the path and taking the first node plus the last letter of every
next node spells `ACGTTGCA`: the genome.

**How the graph is stored (data structures):**
- Nodes get numbers 0, 1, 2… via a second hash table (30-letter code → node
  number).
- Edges are stored in **parallel arrays** indexed by edge number:
  `edge_kmer[]`, `edge_from[]`, `edge_to[]`.
- Each node's outgoing edges form a **linked list stored inside arrays**
  (adjacency list): `first_edge[node]` is the first outgoing edge, and
  `next_edge[edge]` is the next edge leaving the same node. `-1` means "end of
  list". Adding an edge puts it at the front of the list, which is O(1).
- `in_deg[]` and `out_deg[]` count incoming and outgoing edges per node.
- `used[]` marks edges already walked.

**Reading the graph statistics:**
- **Start-like nodes** (more edges out than in): where a stretch of genome
  begins.
- **End-like nodes** (more in than out): where it ends.
- **Branching nodes** (more than one way out): forks, caused by repeats,
  leftover typo chunks, or real biological variation. These are why the result
  comes back in several pieces.

## 2.10 Walking the graph: Eulerian path and Hierholzer's algorithm

The genome is a path through the graph that **uses every edge exactly once**,
because every chunk appears in the genome. A path that uses every edge exactly
once is called an **Eulerian path** (Euler studied it in 1736 with the bridges
of Königsberg).

**Hierholzer's algorithm** finds one in O(V + E) time:
1. Start at a node. Keep taking an unused edge and moving along it, pushing
   each step onto a **stack**.
2. When you get stuck (no unused edges left at the current node), **pop** the
   top of the stack and write that edge to the output.
3. Keep going (maybe the node you popped back to still has unused edges, in
   which case you start walking again from there).
4. When the stack is empty, the output, **read backwards**, is the Eulerian
   path.

Our version:
- Uses an **explicit stack** (arrays), not recursion, so a path with 60,000
  edges can't overflow the call stack.
- **Pass 0** starts walks only from start-like nodes (more out than in), which
  is where stretches of genome begin. **Pass 1** then mops up any edges left
  over (for example loops), starting wherever unused edges remain.
- Taking an edge also marks its **mirror** (`e ^ 1`) as used (2.6).
- `next_unused()` skips over already-used edges at the front of a node's list
  and removes them, so each edge is looked at only a constant number of times.

Real data isn't a perfect single path (gaps, forks), so the output can contain
**jumps** where one edge doesn't connect to the next. The next stage splits at
those jumps.

## 2.11 Turning the walk back into letters (contigs)

Go through the edges in walking order. Start a new piece wherever:
- a new walk begins, or
- the next edge doesn't start where the previous edge ended (a jump).

To spell a piece: write the **first chunk in full** (31 letters), then for each
following edge, add only its **last letter** (because consecutive chunks overlap
by 30 letters). A piece of m edges is 31 + (m − 1) letters long.

Each piece is a **contig** (from "contiguous"): a stretch of genome we're
confident about.

Then:
- The contigs are **sorted longest first** with `qsort`.
- All are written to `contigs.fasta`.
- **N50** is computed: sort pieces longest first and add up their lengths until
  you reach half the total. The length of the piece where you cross half is the
  N50. Higher means longer pieces. (It's like a median, but weighted by
  length.) For ERR4204296, N50 = 7,540: half of all the rebuilt letters are in
  pieces at least 7,540 long.

## 2.12 Scoring the result

Only now do we look at the official genome. For each contig:

1. **Find where it belongs.** First build an index (hash table): every 31-letter
   chunk of the official genome → its position. Then slide along the contig
   until one of its chunks is found in the index. That tells us where the
   contig starts in the genome.
2. **If not found,** maybe it was spelled from the other strand: take the
   contig's mirror and try again. (This counts as "Contigs on the other
   strand".) If neither works, it's a **junk contig**, built from leftover
   typo chunks or lab leftovers ("Contigs not found in genome").
3. **Compare letter by letter** using **edit distance**: the minimum number of
   single-letter changes (substitute, insert or delete) that turn our contig
   into that stretch of genome.
   - **Dynamic programming:** `D[i][j]` = edit distance between the first i
     letters of ours and the first j letters of theirs.
   - `D[i][j] = min( D[i-1][j-1] + (letters differ ? 1 : 0),  D[i-1][j] + 1,  D[i][j-1] + 1 )`
   - The table would be 9,000 × 9,000 = 81 million cells, so we keep **only
     two rows** at a time (O(m) memory instead of O(n·m)).
   - An **N** in the official genome matches anything.
4. Mark the genome positions this contig covers.

The scores:
- **Genome recovered (genome fraction)** = covered known positions ÷ all known
  (non-N) positions.
- **Letters correct (identity)** = (letters in placed contigs − total edits) ÷
  letters in placed contigs. Junk contigs are not part of this number; they
  are reported separately.
- **Single-letter differences:** positions where our letter differs, shown as
  `position:theirs>ours`, for example `25324:C>A`.
- **Missing stretches:** genome positions no contig covers.

## 2.13 Full worked example: the toy genome

Files: `data/toy.fasta` contains `ACGTTGCA`. `data/toy_fragments.txt` contains 7
fragments, the last one with a typo:
```
ACGTT  ACGTT  CGTTG  GTTGC  TTGCA  TTGCA  GTAGC   <- GTAGC has a typo
```
Run it:
```bash
./assembler data/toy.fasta -reads data/toy_fragments.txt -k 3 -min 2 -strands 1
```
(`-k 3`: chunks of 3. `-min 2`: drop chunks seen fewer than 2 times.
`-strands 1`: one strand only, see 2.6.)

**Stage 3, cut and count.** Each 5-letter fragment gives 3 chunks:

| Chunk | Count | |
|---|---|---|
| ACG | 2 | real |
| CGT | 3 | real |
| GTT | 4 | real |
| TTG | 4 | real |
| TGC | 3 | real |
| GCA | 2 | real |
| GTA | 1 | typo |
| TAG | 1 | typo |
| AGC | 1 | typo |

The output shows: 9 different chunks; 3 seen once, 2 seen twice, 2 seen 3
times, 2 seen 4 times.

**Stage 4:** threshold 2 → keep 6, remove the 3 typo chunks.

**Stage 5:** 7 nodes (AC, CG, GT, TT, TG, GC, CA) and 6 edges. One start-like
node (AC), one end-like node (CA), no branches.

**Stage 6:** the walk goes AC → CG → GT → TT → TG → GC → CA. Spell it: `ACG` +
`T` + `T` + `G` + `C` + `A` = **`ACGTTGCA`**. 1 contig, 8 letters.

**Stage 7:** 100% recovered, 100% correct.

This is the whole algorithm. The real run does exactly the same thing with
31-letter chunks and 20 million chunk sightings.

## 2.14 Reading the real output, stage by stage

Command:
```bash
./assembler data/real/ERR4204296.consensus.fasta -reads data/real/ERR4204296.fastq
```
The output, with explanations:

```
=== Stage 1: Load genome ===
  Length        : 29903 letters
  Starts with   : NNNNNNNNNNNNNNCCTTCCCAGG...
```
The official answer is loaded and kept aside for Stage 7. It starts with 14
unknown letters (N).

```
=== Stage 2: Load fragments ===
  Fragments     : 147184  (lengths 52-151, 199 contain N)
  Letters       : 21832541  (about 730x coverage)
  Fragment 1    : GTCAACGACAGTAATTAGTTATTAATTATACTG...
```
147,184 real fragments, 21.8 million letters in total. That's every position
read about 730 times. 199 fragments contain an N (the machine couldn't read a
letter); chunks containing N are skipped.

```
=== Stage 3: Cut fragments into 31-letter chunks and count them ===
  Different chunks : 1490594  (a chunk and its mirror count as one)
    N =  1  : 1127315
    N =  2  : 199581
    ...
    N = 11+ : 32864
```
1.49 million different chunks, but the genome only has about 30,000. The rest
are typos. The histogram is the typo pile (2.8).

```
=== Stage 4: Remove chunks seen fewer than 57 times (typos) ===
  Typical count of a real chunk : 572
  Threshold     : 57
  Kept          : 29863
  Removed       : 1460731
```
Real chunks are seen about 572 times. Everything under 57 is deleted. 29,863
chunks survive, almost exactly one per genome position. 98% of the different
chunks were junk.

```
=== Stage 5: Build de Bruijn graph (both strands) ===
  Nodes (30-letter pieces) : 59730
  Edges (chunks x 2)       : 59726
  Start-like nodes (out > in) : 30
  End-like nodes   (in > out) : 30
  Branching nodes  (out > 1)  : 13
```
29,863 chunks × 2 (each chunk and its mirror) = 59,726 edges. A perfect single
genome would have 1 start and 1 end per strand. We have 30 starts and 13 forks,
which means the graph has some breaks and branches. That's why we'll get
several pieces.

```
=== Stage 6: Walk the graph (Hierholzer) and spell out contigs ===
  Contigs       : 17  (saved to contigs.fasta)
  Longest       : 9417 letters
  Total length  : 30373 letters
  N50           : 7540
```
17 pieces; the biggest is 9,417 letters, about a third of the genome. The total
is slightly more than the genome (30,373 vs 29,903) because neighbouring pieces
overlap a little at their ends and a few are junk.

```
=== Stage 7: Compare with the reference genome ===
  Unknown (N) letters in genome      : 47  (not scored)
  Genome recovered (genome fraction) : 99.97%  (29846 of 29856 letters)
  Letters matching (identity)        : 99.8674%  (40 differences in 30164 letters)
  Contigs on the other strand        : 5  (flipped before comparing)
  Contigs not found in genome        : 6
  Single-letter differences          : 1 at genome positions:
    25324:C>A
  Missing stretch                    : positions 7588-7591 (4 letters)
  Missing stretch                    : positions 29865-29870 (6 letters)
```
- Only **10 known letters** of the genome are missing (two tiny gaps).
- 40 letter differences out of 30,164.
- 5 pieces came out as mirrors (normal: about half the data is mirrored).
- 6 junk pieces matched nowhere.
- Only 1 of the 40 differences is a clean single-letter difference
  (25324:C>A). The rest sit in short pieces that only partly match the
  genome. In a similar sample (ERR4204399) we checked these and found real
  biology, not mistakes: the virus makes shortened copies of its genes inside
  the cell (subgenomic RNA), and those molecules are in the sample too.

## 2.15 All results

**Real data** (9 samples): see the table in Part 1. Summary:
- **Capture samples** (even coverage): 3 of 6 recover 99.9%+. The other 3 are
  lower-quality samples (their official genomes also have many N letters) and
  come back in 70–97 pieces at 96.8–99.1%.
- **Amplicon samples** (uneven coverage): extremely accurate (99.99–100%
  correct) but recover less (94.4–98.5%).
- **Letters correct is 99.77–100% on every sample.**
- **Mutations:** if you compare a sample against the 2020 Wuhan genome instead
  of its own official genome, the differences that show up are the real
  mutations of that UK virus (for example D614G at position 23403, a famous
  spike protein mutation). They all disappear when comparing against the
  official genome, which means our assembler and the professional pipeline
  agree on every one.

**Simulated data** (`./assembler data/sars_cov2.fasta -seed 42`):
21 pieces, 99.94% recovered, 99.997% correct.

## 2.16 Why it isn't 100% and isn't one piece

1. **Uneven coverage (the biggest issue).** We use **one threshold for the
   whole genome**. In amplicon data, some regions are read thousands of times
   and others only dozens. Real chunks in weak regions fall below the threshold
   and get deleted with the typos, leaving gaps. Real assemblers use a local
   threshold that compares each chunk with its neighbourhood.
2. **Forks in the graph.** Leftover typo chunks that slipped past the threshold
   create small dead-end branches ("tips") and bubbles. At every fork the walk
   has to choose, and the contig is broken there. Real assemblers clean these up
   before walking. We don't.
3. **Repeats.** If the same 31+ letter stretch appears twice in a genome, the
   graph can't know which way to go. COVID has few repeats, so this matters
   little here, but it matters for HIV and mpox (2.17).
4. **Real biology.** Subgenomic RNA (shortened gene copies) and small
   variations in the patient's virus population create extra branches and
   "differences" that are real molecules, not errors.
5. **Things we ignore:** quality scores, lab-added adapter sequences at fragment
   ends, and pairing information between the two reads of a pair.

## 2.17 Simulation mode and other viruses

If you run the program **without** `-reads`, it acts as a **fake sequencing
machine**:
- It takes the genome you give it.
- It cuts random 100-letter fragments until coverage is 20×.
- It adds 1% random typos, and flips about half of the fragments to the other
  strand.
- It saves them to `fragments.txt` and assembles them.

Every run gives a different random cut; `-seed 42` repeats a run exactly. This
is useful for **experiments**, because we know the exact answer and can change
one thing at a time:

| Change | Result |
|---|---|
| Default (20×, 1% typos, k = 31) | 21 pieces, 99.94% recovered, 99.997% correct |
| Coverage 40× | whole genome in 1 piece |
| Coverage 5× | only about 91% recovered (too few overlaps) |
| k = 15 | only about 77% correct (short chunks repeat) |

**Other viruses:** the program has nothing COVID-specific in it. Six other
virus genomes (from NCBI) in `data/other/` were tested with simulated
fragments:

| Virus | Genome size | Pieces | Recovered | Correct |
|---|---|---|---|---|
| Hepatitis B | 3,182 | 1 | 98.18% | 100% |
| phiX174 | 5,386 | 2 | 99.54% | 100% |
| Dengue 2 | 10,723 | 6 | 99.22% | 100% |
| Ebola | 18,959 | 10 | 99.87% | 100% |
| HIV-1 | 9,181 | 9 | 98.38% | 99.12% (repeats at both ends) |
| Mpox | 197,209 | 92 | 96.68% | 99.86% (large, many repeats) |

Run one with `./assembler data/other/ebola.fasta -seed 42`.

We also tried **real** non-COVID fragments: phiX174 (run ERR266411). The whole
genome came back as **one piece**, 99.9% identical. But **don't demo that
one**: phiX174's genome is a circle, our scorer assumes a straight line, and it
wrongly prints 25%.

## 2.18 Speed

| Stage | Time complexity |
|---|---|
| Load fragments | O(total letters) |
| Count chunks | O(total letters): one rolling update plus one O(1) hash lookup per letter |
| Filter | O(table size) |
| Build graph | O(edges) |
| Walk graph (Hierholzer) | O(nodes + edges) |
| Sort contigs | O(C log C) |
| Edit distance | O(n × m) per contig, O(m) memory |

A real sample takes **about 2 seconds** and about 110 MB of memory. Without the
hash table, comparing 20 million chunks with each other would take roughly 10¹⁴
steps.

---

# Part 3: The code, line by line

`assembler.c` has 964 lines in 10 sections. Line numbers below match the file.
Blocks of very similar lines are explained together.

### Lines 1–23: header comment and includes

```c
/*  assembler.c - Rebuild a virus genome from scrambled DNA fragments ...
 *  Build (in WSL):   gcc -O2 -o assembler assembler.c
 *  Run:  ./assembler data/sars_cov2.fasta ...                            */
```
- **1–16:** a comment explaining what the file does, how to build it, and
  example commands. Lines 13–15 make the key point: the genome file is only
  used to *make* simulated fragments and to *check* the answer. The assembly
  itself (stages 3–6) sees only the fragments.
- **18–23:** standard libraries:
  - `stdio.h`: printing and files (`printf`, `fopen`, `fgets`)
  - `stdlib.h`: memory (`malloc`, `free`), `rand`, `qsort`, `atoi`
  - `string.h`: `strlen`, `strcmp`, `memcpy`
  - `stdint.h`: exact-size integers `uint64_t` and `uint32_t`
  - `ctype.h`: `toupper`, `isalpha`
  - `time.h`: `clock()` for timing, `time()` for the random seed

### Lines 25–41: settings

```c
static int      K         = 31;    /* chunk (k-mer) length            */
static int      READ_LEN  = 100;   /* fragment length (simulation)    */
static double   COVERAGE  = 20;    /* simulation coverage             */
static double   ERR_RATE  = 0.01;  /* simulation typo chance          */
static int      MIN_COUNT = 0;     /* 0 = choose threshold automatically */
static unsigned SEED      = 0;     /* 0 = pick from the clock         */
static int      STRANDS   = 2;     /* 2 = both strands, 1 = one strand */
#define HIST_MAX 100000
static const char BASES[] = "ACGT";
```
- These are **global variables** with default values. Each can be changed from
  the command line (see `main`). `static` means "only visible in this file".
- `READ_LEN`, `COVERAGE` and `ERR_RATE` are only used in simulation mode.
- `HIST_MAX`: the histogram has 100,001 buckets; any count above 100,000 goes
  into the last one.
- `BASES`: turns a code back into a letter. `BASES[2]` is `'G'`.

### Lines 43–75: small helpers

```c
static void *xmalloc(size_t n)
{
    void *p = malloc(n);
    if (!p) { fprintf(stderr, "Out of memory\n"); exit(1); }
    return p;
}
```
- **45–64:** `xmalloc`, `xcalloc` and `xrealloc` are wrappers around `malloc`,
  `calloc` (allocate and fill with zeros) and `realloc` (resize). If memory
  runs out they print an error and stop, so the rest of the code never has to
  check for `NULL`.
- **66–69:** `seconds_since(start)` returns the CPU seconds since `start`. Used
  for the "Time" line of every stage.
- **72–75:** `rand01()` returns a random decimal in [0, 1). `rand()` gives an
  integer from 0 to `RAND_MAX`; dividing by `RAND_MAX + 1` scales it. Used to
  decide "does this letter get a typo?" in simulation.

### Lines 77–139: DNA letters and the 2-bit encoding

```c
static int is_base(char c) { return c == 'A' || c == 'C' || c == 'G' || c == 'T'; }
```
- **80–83:** `is_base`: true for A, C, G, T; false for N or anything else.

```c
static int base_code(char c)
{
    switch (c) {
    case 'A': return 0;
    case 'C': return 1;
    case 'G': return 2;
    default:  return 3;   /* 'T' */
    }
}
```
- **85–93:** `base_code`: letter → 2-bit number (A=0, C=1, G=2, T=3). Only
  called on real letters, so `default` means T.

```c
static char complement(char c)  /* A<->T, C<->G, anything else -> N */
```
- **96–105:** `complement`: the partner letter on the other strand.

```c
static void decode(uint64_t code, int len, char *out)
{
    for (int i = len - 1; i >= 0; i--) {
        out[i] = BASES[code & 3];
        code >>= 2;
    }
    out[len] = '\0';
}
```
- **108–115:** `decode`: number → letters. `code & 3` takes the lowest 2 bits,
  which is the **last** letter, so it fills the string from the end backwards,
  then shifts right by 2 to bring the next letter down.

```c
static uint64_t revcomp_code(uint64_t code, int len)
{
    uint64_t rc = 0;
    for (int i = 0; i < len; i++) {
        rc = (rc << 2) | (3 - (code & 3));
        code >>= 2;
    }
    return rc;
}
```
- **122–130:** `revcomp_code`: mirror of an encoded chunk. It takes letters off
  the **end** of `code` one by one (`code & 3`), swaps each (`3 - b`), and
  pushes them onto the **end** of `rc`. Taking from the back and adding to the
  back reverses the order. Swapping gives the complement. Together: reverse
  complement.

```c
static void revcomp_string(char *s, int len)
{
    for (int i = 0, j = len - 1; i <= j; i++, j--) {
        char a = s[i], b = s[j];
        s[i] = complement(b);
        s[j] = complement(a);
    }
}
```
- **132–139:** `revcomp_string`: the same for a text string, in place. Two
  pointers start at both ends and move inwards, swapping the letters and
  complementing them (the classic "reverse an array" two-pointer loop, plus
  complementing).

### Lines 141–226: the hash table

```c
typedef struct {
    uint64_t      *keys;
    uint32_t      *vals;
    unsigned char *used;   /* 1 if the slot holds a key */
    uint64_t       cap;    /* number of slots, always a power of 2 */
    uint64_t       size;   /* number of keys stored */
} HashTable;
```
- **149–155:** the struct: three parallel arrays (slot i holds `keys[i]`,
  `vals[i]`, `used[i]`), plus the capacity and the number of stored keys.

```c
static HashTable ht_create(uint64_t max_keys)
{
    HashTable t;
    t.cap = 1;
    while (t.cap < 2 * max_keys) t.cap <<= 1;
    t.keys = xmalloc(t.cap * sizeof(uint64_t));
    t.vals = xmalloc(t.cap * sizeof(uint32_t));
    t.used = xcalloc(t.cap, 1);
    t.size = 0;
    return t;
}
```
- **157–167:** `ht_create`: picks the smallest power of 2 that is at least
  twice the expected number of keys (`cap <<= 1` doubles it). Allocates the
  arrays. `used` is zero-filled with `xcalloc`, so all slots start empty.

```c
static void ht_free(HashTable *t) { free(t->keys); free(t->vals); free(t->used); }
```
- **169–174:** frees the three arrays.

```c
static uint64_t ht_slot(const HashTable *t, uint64_t key)
{
    uint64_t h = key * 0x9E3779B97F4A7C15ULL;   /* scramble the bits */
    h ^= h >> 32;
    uint64_t i = h & (t->cap - 1);              /* same as h % cap   */
    while (t->used[i] && t->keys[i] != key)
        i = (i + 1) & (t->cap - 1);             /* linear probing    */
    return i;
}
```
- **177–185:** `ht_slot`: the heart of the hash table. It returns the slot
  where `key` is, or the empty slot where it should go.
  - **179:** multiply by a large odd constant (golden ratio based). This mixes
    the bits so similar keys spread out.
  - **180:** XOR the top half into the bottom half, so the high bits also
    affect the slot.
  - **181:** keep the low bits. Since `cap` is a power of 2, `& (cap - 1)` is
    the same as `% cap`.
  - **182–183:** linear probing: while the slot is taken by a **different**
    key, move to the next slot (wrapping around at the end).

```c
static void ht_grow(HashTable *t)
{
    HashTable bigger = ht_create(t->cap);
    for (uint64_t i = 0; i < t->cap; i++) {
        if (!t->used[i]) continue;
        uint64_t j = ht_slot(&bigger, t->keys[i]);
        bigger.used[j] = 1;
        bigger.keys[j] = t->keys[i];
        bigger.vals[j] = t->vals[i];
        bigger.size++;
    }
    ht_free(t);
    *t = bigger;
}
```
- **188–201:** `ht_grow` (rehashing): creates a table with twice the capacity
  (`ht_create(cap)` makes at least 2 × cap slots), re-inserts every key into
  its new slot (slots change because `cap` changed), frees the old arrays and
  replaces the table with the bigger one.

```c
static uint32_t *ht_get_or_add(HashTable *t, uint64_t key, int *is_new)
{
    if (2 * (t->size + 1) > t->cap) ht_grow(t);
    uint64_t i = ht_slot(t, key);
    *is_new = !t->used[i];
    if (*is_new) {
        t->used[i] = 1;
        t->keys[i] = key;
        t->vals[i] = 0;
        t->size++;
    }
    return &t->vals[i];
}
```
- **205–217:** `ht_get_or_add`: the main operation.
  - **207:** if adding one more key would make the table more than half full,
    grow it first.
  - **208:** find the slot.
  - **209–215:** if the slot is empty, the key is new: claim the slot, store
    the key, set the value to 0, and tell the caller with `*is_new`.
  - **216:** return a **pointer** to the value, so the caller can change it
    directly. For example, `(*ht_get_or_add(...))++` adds 1 to a count.

```c
static int ht_find(const HashTable *t, uint64_t key, uint32_t *val)
```
- **220–226:** `ht_find`: look up without adding. Returns 1 and writes the
  value if the key is there, else 0.

### Lines 228–257: Stage 1, load the genome (`read_fasta`)

```c
static char *read_fasta(const char *path, int *len_out)
{
    FILE *f = fopen(path, "r");
    if (!f) { perror(path); exit(1); }
    int cap = 1024, len = 0, records = 0;
    char *seq = xmalloc(cap);
    char line[4096];
    while (fgets(line, sizeof line, f)) {
        if (line[0] == '>') {
            if (++records > 1) break;
            continue;
        }
        for (char *p = line; *p; p++) {
            char c = (char)toupper((unsigned char)*p);
            if (!isalpha((unsigned char)c)) continue;
            if (len + 1 >= cap) { cap *= 2; seq = xrealloc(seq, cap); }
            seq[len++] = is_base(c) ? c : 'N';
        }
    }
    fclose(f);
    seq[len] = '\0';
    *len_out = len;
    return seq;
}
```
- **234–235:** open the file; if that fails, print why and stop.
- **237–239:** `seq` is a **dynamic array** (starts at 1,024 bytes and doubles
  when full). `line` is a buffer for one line.
- **241:** read the file line by line.
- **242–245:** a `>` line is a name line. Skip the first; if a second record
  starts, stop (we only read the first genome in the file).
- **246–251:** for every character: make it uppercase, skip anything that
  isn't a letter (spaces, newlines), double the array if needed, and store it.
  A, C, G and T are kept as they are; any other letter becomes `N`.
- **253–256:** close the file, end the string with `'\0'`, return the length
  through `len_out` and the string itself.

### Lines 259–294: Stage 2a, simulate fragments (`simulate_reads`)

Only used when no `-reads` file is given.
```c
    int n = (int)(COVERAGE * g_len / READ_LEN);
```
- **267:** how many fragments: coverage × genome length ÷ fragment length. For
  20× on 29,903 letters with 100-letter fragments: 5,980 fragments.

```c
    for (int i = 0; i < n; i++) {
        int start = rand() % (g_len - READ_LEN + 1);
        char *r = xmalloc(READ_LEN + 1);
        memcpy(r, genome + start, READ_LEN);
        r[READ_LEN] = '\0';
```
- **271–275:** for each fragment, pick a random start position and copy 100
  letters from the genome.

```c
        for (int j = 0; j < READ_LEN; j++) {
            if (rand01() < ERR_RATE) {
                r[j] = BASES[(base_code(r[j]) + 1 + rand() % 3) % 4];
                errors++;
            }
        }
```
- **277–283:** typos: each letter has a 1% chance of being replaced. `+ 1 +
  rand() % 3` adds 1, 2 or 3 to the letter's code, and `% 4` wraps around, so
  the new letter is always one of the **other** three.

```c
        if (STRANDS == 2 && rand() % 2) {
            revcomp_string(r, READ_LEN);
            flipped++;
        }
        reads[i] = r;
```
- **284–288:** with 50% chance, flip the fragment to the other strand, like a
  real machine would. Store it.
- **290–293:** return the count, the number of typos and the number of flipped
  fragments through pointers, and the array of fragments.

### Lines 296–339: Stage 2b, load fragments from a file (`load_reads`) and save them

```c
    int cap = 1024, n = 0, line_no = 0, fastq = -1;
    char **reads = xmalloc(cap * sizeof(char *));
    char line[4096];

    while (fgets(line, sizeof line, f)) {
        if (fastq == -1) fastq = (line[0] == '@');
        line_no++;
        if (fastq ? line_no % 4 != 2 : line[0] == '>') continue;
```
- **308–309:** `reads` is a dynamic array of strings.
- **313:** decide the format from the very first line: if it starts with `@`
  it's FASTQ (`fastq = 1`), otherwise FASTA or plain (`fastq = 0`). `-1`
  means "not decided yet".
- **315:** which lines to skip:
  - In FASTQ, only line 2 of every 4 has letters, so skip lines where
    `line_no % 4 != 2`.
  - Otherwise, skip `>` name lines.

```c
        char *r = xmalloc(strlen(line) + 1);
        int len = 0;
        for (char *p = line; *p; p++) {
            char c = (char)toupper((unsigned char)*p);
            if (isalpha((unsigned char)c)) r[len++] = is_base(c) ? c : 'N';
        }
        r[len] = '\0';
        if (len == 0) { free(r); continue; }
        if (n == cap) { cap *= 2; reads = xrealloc(reads, cap * sizeof(char *)); }
        reads[n++] = r;
```
- **317–323:** copy just the letters (uppercase, non-ACGT → N) into a new
  string.
- **324:** ignore empty lines.
- **325–326:** grow the array if full (doubling) and add the fragment.

```c
static void save_reads(const char *path, char **reads, int n)
```
- **333–339:** writes fragments one per line. Used to save simulated fragments
  to `fragments.txt`, so you can look at them or re-run on them with `-reads`.

### Lines 341–376: Stage 3, cut into chunks and count (`count_kmers`)

```c
static HashTable count_kmers(char **reads, int n_reads)
{
    HashTable counts = ht_create(1024);
    uint64_t mask = (1ULL << (2 * K)) - 1;
    int shift = 2 * (K - 1);
    int is_new;
```
- **354:** a hash table that starts small and grows.
- **355:** `mask` has the lowest 62 bits set (for K = 31). ANDing with it keeps
  only the last 31 letters.
- **356:** `shift` = 60: the bit position of the **first** letter of a chunk.
  Used to insert a letter at the front of the mirror.

```c
    for (int i = 0; i < n_reads; i++) {
        uint64_t fwd = 0, rev = 0;
        int run = 0;
        for (int j = 0; reads[i][j]; j++) {
            char c = reads[i][j];
            if (!is_base(c)) { run = 0; continue; }
            int b = base_code(c);
            fwd = ((fwd << 2) | b) & mask;
            rev = (rev >> 2) | ((uint64_t)(3 - b) << shift);
            if (++run >= K) {
                uint64_t canon = (STRANDS == 2 && rev < fwd) ? rev : fwd;
                (*ht_get_or_add(&counts, canon, &is_new))++;
            }
        }
    }
    return counts;
```
- **359:** for every fragment…
- **360–361:** `fwd` is the current window as a number; `rev` is its mirror.
  `run` counts how many valid letters in a row we've seen.
- **362:** …and for every letter in it.
- **364:** an `N` breaks the window: reset `run`, so no chunk containing the N
  is counted.
- **367:** **rolling update of the window.** Shift left 2 bits (make room),
  OR in the new letter at the end, and mask away the letter that fell off the
  front.
- **368:** **rolling update of the mirror.** The mirror is read backwards, so
  the new letter's partner (`3 - b`) goes in at the **front** (shifted to bit
  60), and everything else moves one place towards the end (`>> 2`, which also
  drops the oldest letter off the end).
- **369:** once at least K valid letters have been seen, the window is a full
  chunk.
- **370:** canonical chunk: the smaller of `fwd` and `rev` (2.6). With
  `-strands 1`, just `fwd`.
- **371:** add 1 to its count in the hash table.

This processes about 20 million chunks in about 1 second, because each step is
a few bit operations and one hash lookup.

### Lines 378–424: Stage 4, remove typo chunks

```c
static int typical_count(const long *hist)
{
    long total = 0, sum = 0;
    for (int c = 2; c <= HIST_MAX; c++) total += (long)c * hist[c];
    for (int c = 2; c <= HIST_MAX; c++) {
        sum += (long)c * hist[c];
        if (2 * sum >= total) return c;
    }
    return 1;
}
```
- **385–394:** `typical_count`: the **weighted median** count.
  - `c * hist[c]` is the total number of **sightings** of chunks seen `c`
    times.
  - Line 388 adds up all sightings (skipping count 1, which is almost all
    typos).
  - Lines 389–392 walk up again until half of all sightings have been passed.
    That count is the typical count of a real chunk.

```c
static int auto_threshold(const long *hist)
{
    int typical = typical_count(hist);
    int dip = 2;
    for (int c = 1; c < 2 * typical && c < HIST_MAX; c++)
        if (hist[c + 1] > hist[c]) { dip = c; break; }
    int tenth = typical / 10;
    return dip > tenth ? dip : tenth;
}
```
- **405–413:** `auto_threshold` (2.8).
  - **408:** default dip of 2, used if no dip is found (very little data).
  - **409–410:** walk the histogram upwards; the first time the next bucket is
    **bigger** than this one, the valley bottom has been found.
  - **411–412:** return the larger of the dip and a tenth of the typical
    count.

```c
static uint64_t *filter_kmers(const HashTable *counts, int threshold, int *n_out)
{
    uint64_t *solid = xmalloc((counts->size + 1) * sizeof(uint64_t));
    int n = 0;
    for (uint64_t i = 0; i < counts->cap; i++)
        if (counts->used[i] && counts->vals[i] >= (uint32_t)threshold)
            solid[n++] = counts->keys[i];
    *n_out = n;
    return solid;
}
```
- **415–424:** `filter_kmers`: go through every slot of the hash table and
  copy the chunks with count ≥ threshold into a plain array, called `solid`
  ("solid" chunks are the trusted ones).

### Lines 426–496: Stage 5, build the graph

```c
typedef struct {
    int            n_nodes, n_edges;
    uint64_t      *edge_kmer;    /* the chunk this edge stands for   */
    int           *edge_from;    /* node the edge leaves             */
    int           *edge_to;      /* node the edge enters             */
    int           *next_edge;    /* next outgoing edge of edge_from  */
    int           *first_edge;   /* first outgoing edge of a node    */
    int           *in_deg, *out_deg;
    unsigned char *used;         /* 1 once the edge or its mirror is walked */
} Graph;
```
- **442–451:** the graph struct (2.9). Edge arrays are indexed by edge number;
  `first_edge`, `in_deg` and `out_deg` by node number.

```c
static int node_id(HashTable *ids, uint64_t code, int *n_nodes)
{
    int is_new;
    uint32_t *id = ht_get_or_add(ids, code, &is_new);
    if (is_new) *id = (uint32_t)(*n_nodes)++;
    return (int)*id;
}
```
- **453–459:** `node_id`: gives each 30-letter piece a node number. If the
  piece is new, give it the next free number (0, 1, 2…); otherwise return its
  existing number. Same piece → same node, which is what connects overlapping
  chunks.

```c
    int n_edges   = STRANDS * n_solid;
    int max_nodes = 2 * n_edges + 1;
    ...allocate arrays...
    for (int v = 0; v < max_nodes; v++) g.first_edge[v] = -1;
```
- **464–476:** number of edges = 2 × chunks (each chunk and its mirror). Each
  edge brings at most 2 new nodes, so allocate for `2 × edges + 1` nodes. All
  adjacency lists start empty (`-1`). Degree arrays start at 0 (`xcalloc`).

```c
    HashTable ids = ht_create(max_nodes);
    uint64_t suffix_mask = (1ULL << (2 * (K - 1))) - 1;

    for (int e = 0; e < n_edges; e++) {
        uint64_t kmer = solid[e / STRANDS];
        if (e % STRANDS == 1) kmer = revcomp_code(kmer, K);
        int from = node_id(&ids, kmer >> 2, &g.n_nodes);
        int to   = node_id(&ids, kmer & suffix_mask, &g.n_nodes);
        g.edge_kmer[e] = kmer;
        g.edge_from[e] = from;
        g.edge_to[e]   = to;
        g.next_edge[e] = g.first_edge[from];
        g.first_edge[from] = e;
        g.out_deg[from]++;
        g.in_deg[to]++;
    }
    ht_free(&ids);
```
- **478:** hash table for 30-letter piece → node number.
- **479:** `suffix_mask` keeps the last 30 letters (60 bits).
- **482:** edges 0 and 1 both come from chunk 0, edges 2 and 3 from chunk 1,
  and so on (`e / 2`).
- **483:** odd edges are the **mirror** of the chunk. That's why the mirror of
  edge e is `e ^ 1`.
- **484:** `kmer >> 2` drops the last letter, leaving the **first 30
  letters**: the "from" node.
- **485:** `kmer & suffix_mask` drops the first letter, leaving the **last 30
  letters**: the "to" node.
- **486–488:** store the edge.
- **489–490:** insert the edge at the **front** of the "from" node's linked
  list. The new edge points to the old first edge, then becomes the first edge.
  O(1).
- **491–492:** update the degrees.
- **494:** the node-number table isn't needed any more.

### Lines 498–563: Stage 6, walk the graph (Hierholzer)

```c
static int next_unused(Graph *g, int v)
{
    int e = g->first_edge[v];
    while (e != -1 && g->used[e]) e = g->next_edge[e];
    g->first_edge[v] = e;
    return e;
}
```
- **511–517:** `next_unused`: first unused edge leaving node v, or -1. It skips
  used edges at the front of the list, then **cuts them off** (line 515), so
  they're never looked at again. This keeps the whole walk O(V + E).

```c
    int *stack_node = xmalloc((g->n_edges + 1) * sizeof(int));
    int *stack_edge = xmalloc((g->n_edges + 1) * sizeof(int));
    int *walk       = xmalloc((g->n_edges + 1) * sizeof(int));
```
- **521–523:** the explicit stack is two parallel arrays: the node we're at,
  and the edge we used to arrive there. `walk` collects edges as they're
  popped. Each can hold every edge at most once.

```c
    for (int pass = 0; pass < 2; pass++) {
        for (int s = 0; s < g->n_nodes; s++) {
            if (next_unused(g, s) == -1) continue;
            if (pass == 0 && g->out_deg[s] <= g->in_deg[s]) continue;
```
- **527–530:** try every node as a starting point. Skip nodes with no unused
  edges left. In pass 0, only start from **start-like nodes** (out > in). In
  pass 1, start anywhere edges are left (loops, leftovers).

```c
            int top = 0, n_walk = 0;
            stack_node[0] = s;
            stack_edge[0] = -1;
```
- **532–534:** push the start node. It wasn't reached by any edge, so its edge
  is -1.

```c
            while (top >= 0) {
                int v = stack_node[top];
                int e = next_unused(g, v);
                if (e != -1) {
                    g->used[e] = 1;
                    if (STRANDS == 2) g->used[e ^ 1] = 1;
                    g->first_edge[v] = g->next_edge[e];
                    top++;
                    stack_node[top] = g->edge_to[e];
                    stack_edge[top] = e;
                } else {
                    if (stack_edge[top] != -1) walk[n_walk++] = stack_edge[top];
                    top--;
                }
            }
```
- **536:** loop until the stack is empty.
- **537–538:** look at the node on top of the stack and find an unused edge.
- **539–546:** **there is one: move forward.**
  - mark it used, and also its mirror (`e ^ 1`)
  - remove it from the front of v's list (line 543)
  - push the node it leads to, remembering the edge
- **547–551:** **stuck: step back.** Pop the top and record the edge we came
  in by. This is Hierholzer's key idea: edges are recorded in **reverse**
  order, when we back out of them.

```c
            order[n_order++] = -1;
            for (int i = n_walk - 1; i >= 0; i--) order[n_order++] = walk[i];
```
- **555–556:** write a `-1` marker ("new walk starts here"), then the edges
  in the **correct** order (reversed again).
- **559–562:** free the stack and return how many entries were written.

### Lines 565–618: Stage 6b, edges to letters, sorting, N50

```c
typedef struct { char *seq; int len; } Contig;
```
- **572–575:** a contig is a string and its length.

```c
static int build_contigs(const Graph *g, const int *order, int n_order, Contig *contigs)
{
    int n = 0;
    for (int i = 0; i < n_order; i++) {
        if (order[i] == -1) continue;
        int j = i + 1;
        while (j < n_order && order[j] != -1 &&
               g->edge_from[order[j]] == g->edge_to[order[j - 1]])
            j++;
```
- **580–581:** go through the walk order, skipping `-1` markers.
- **584–587:** starting at edge i, extend j as long as the next edge **starts
  where the previous one ended** (they connect). Stop at a marker or a jump.
  Edges i to j−1 form one contig.

```c
        int len = K + (j - i - 1);
        char *s = xmalloc(len + 1);
        decode(g->edge_kmer[order[i]], K, s);
        for (int t = i + 1; t < j; t++)
            s[K + (t - i - 1)] = BASES[g->edge_kmer[order[t]] & 3];
        s[len] = '\0';
        contigs[n].seq = s;
        contigs[n].len = len;
        n++;
        i = j - 1;
```
- **589:** length = 31 letters for the first chunk, plus 1 for each following
  edge.
- **591:** write the first chunk in full.
- **592–593:** for each following edge, add only its **last letter** (`& 3` =
  lowest 2 bits).
- **596–599:** save the contig and continue after it.

```c
static int by_length_desc(const void *a, const void *b)
{
    return ((const Contig *)b)->len - ((const Contig *)a)->len;
}
```
- **604–607:** comparison function for `qsort`: returns a positive number if b
  is longer than a, so the longest contigs come first.

```c
static int n50(const Contig *contigs, int n, long total)
{
    long sum = 0;
    for (int i = 0; i < n; i++) {
        sum += contigs[i].len;
        if (2 * sum >= total) return contigs[i].len;
    }
    return 0;
}
```
- **610–618:** N50 (2.11): contigs are already sorted longest first; add
  lengths until half the total is reached, then return that contig's length.

### Lines 620–772: Stage 7, check the answer

```c
static int edit_distance(const char *a, int n, const char *b, int m)
{
    int *prev = xmalloc((m + 1) * sizeof(int));
    int *cur  = xmalloc((m + 1) * sizeof(int));
    for (int j = 0; j <= m; j++) prev[j] = j;
    for (int i = 1; i <= n; i++) {
        cur[0] = i;
        for (int j = 1; j <= m; j++) {
            int sub = prev[j - 1] + (a[i - 1] != b[j - 1] && b[j - 1] != 'N');
            int del = prev[j] + 1;
            int ins = cur[j - 1] + 1;
            int best = sub < del ? sub : del;
            cur[j] = best < ins ? best : ins;
        }
        int *tmp = prev; prev = cur; cur = tmp;
    }
    int result = prev[m];
    free(prev); free(cur);
    return result;
}
```
- **625–646:** the classic edit-distance DP (2.12), keeping only two rows.
  - **630:** row 0: turning an empty string into j letters takes j
    insertions.
  - **632:** column 0: turning i letters into nothing takes i deletions.
  - **634:** **substitute/match:** diagonal cell, +1 if the letters differ
    (an N in the genome counts as a match).
  - **635:** **delete** a letter of ours: cell above, +1.
  - **636:** **insert** a letter: cell to the left, +1.
  - **637–638:** take the smallest of the three.
  - **640:** swap the two row pointers: the current row becomes the previous
    one. (No copying needed.)
  - **642:** the answer is the bottom-right cell.

```c
static int place(const HashTable *where, const char *s, int len, int *start)
{
    uint64_t mask = (1ULL << (2 * K)) - 1, code = 0;
    for (int i = 0; i < len; i++) {
        code = ((code << 2) | base_code(s[i])) & mask;
        uint32_t pos;
        if (i >= K - 1 && ht_find(where, code, &pos)) {
            *start = (int)pos - (i - K + 1);
            return 1;
        }
    }
    return 0;
}
```
- **650–662:** `place`: where does contig `s` start in the genome? Slide a
  31-letter window along it (same rolling update as Stage 3) and look each
  chunk up in the genome index. At the first hit: the chunk starting at
  contig position `i - K + 1` sits at genome position `pos`, so the contig
  starts at `pos - (i - K + 1)`. Returns 0 if no chunk is found at all.

```c
    HashTable where = ht_create(g_len);
    ...
    for (int p = 0; p < g_len; p++) {
        if (!is_base(genome[p])) { run = 0; continue; }
        code = ((code << 2) | base_code(genome[p])) & mask;
        if (++run >= K) {
            uint32_t *pos = ht_get_or_add(&where, code, &is_new);
            if (is_new) *pos = (uint32_t)(p - K + 1);
        }
    }
```
- **672–682:** build the genome index: every 31-letter chunk of the official
  genome → its start position (first occurrence). Chunks containing N are
  skipped.

```c
    unsigned char *covered = xcalloc(g_len, 1);
    char *diff_letter = xcalloc(g_len, 1);
    long placed_len = 0, total_edits = 0;
    int unplaced = 0, flipped = 0;
```
- **684–687:** `covered[p]` = 1 if some contig covers genome position p.
  `diff_letter[p]` = our letter where it differs from the genome. Counters for
  the scores.

```c
    for (int c = 0; c < n_contigs; c++) {
        int len = contigs[c].len, start;
        char *s = contigs[c].seq, *mirror = NULL;
        if (!place(&where, s, len, &start)) {
            mirror = xmalloc(len + 1);
            memcpy(mirror, s, len + 1);
            revcomp_string(mirror, len);
            s = mirror;
            if (!place(&where, s, len, &start)) { unplaced++; free(mirror); continue; }
            flipped++;
        }
```
- **689–701:** for each contig, try to place it. If that fails, make its
  mirror and try again. If that fails too, it's junk (`unplaced++`); skip it.

```c
        int skip = start < 0 ? -start : 0;
        start += skip;
        int ref_len = len - skip < g_len - start ? len - skip : g_len - start;
        int edits = edit_distance(s + skip, len - skip, genome + start, ref_len);
        total_edits += edits;
        placed_len  += len;
```
- **703–705:** if the contig hangs off the start of the genome (start < 0),
  skip that part. Clip the stretch of genome to compare (`ref_len`) so it
  doesn't run past the genome's end.
- **706–708:** edit distance between the contig and its stretch of genome;
  add it to the totals.

```c
        int mismatches = 0;
        for (int p = 0; p < ref_len; p++)
            mismatches += s[skip + p] != genome[start + p] && genome[start + p] != 'N';
        for (int p = 0; p < ref_len; p++) {
            covered[start + p] = 1;
            if (mismatches <= edits && s[skip + p] != genome[start + p] &&
                genome[start + p] != 'N')
                diff_letter[start + p] = s[skip + p];
        }
        free(mirror);
    }
```
- **710–712:** count simple position-by-position mismatches.
- **713–720:** mark the covered positions. Record single-letter differences,
  but only if the simple count isn't bigger than the edit distance. If it is,
  an insertion or deletion has shifted everything out of line, and listing
  "differences" would be misleading.

```c
    long n_covered = 0, n_known = 0;
    for (int p = 0; p < g_len; p++) {
        if (genome[p] == 'N') continue;
        n_known++;
        n_covered += covered[p];
    }
```
- **725–730:** count known (non-N) positions and how many of them are
  covered.

- **732–740:** print the scores:
  - genome fraction = covered ÷ known
  - identity = (placed letters − edits) ÷ placed letters
  - the number of flipped and junk contigs
- **742–753:** print up to 30 single-letter differences as
  `position:genome>ours` (positions start at 1 for humans, so `p + 1`).
- **756–767:** find runs of uncovered known positions (missing stretches) and
  print the first 5.
- **769–771:** free memory.

### Lines 774–964: `usage` and `main`

```c
static void usage(const char *prog)
```
- **776–789:** prints the list of options and exits. Shown when the command
  is wrong.

```c
int main(int argc, char **argv)
{
    if (argc < 2) usage(argv[0]);
    const char *reads_path = NULL;
    for (int i = 2; i < argc; i++) {
        if (i + 1 >= argc) usage(argv[0]);
        if      (!strcmp(argv[i], "-k"))     K         = atoi(argv[++i]);
        ...
        else if (!strcmp(argv[i], "-reads")) reads_path = argv[++i];
        ...
        else usage(argv[0]);
    }
```
- **793:** the genome file (`argv[1]`) is required.
- **796–807:** read the options starting from `argv[2]`. Every option needs a
  value after it (line 797). `strcmp` returns 0 when strings are equal, so
  `!strcmp` means "matches". `atoi` and `atof` turn text into numbers.
  `argv[++i]` moves past the value.
- **808–809:** check that k is between 2 and 31 (it must fit in 64 bits) and
  that strands is 1 or 2.
- **810–811:** if no seed was given, use the current time, so every run is
  different. `srand` starts the random number generator.

- **816–825, Stage 1:** call `read_fasta` on `argv[1]`, stop if it has no
  letters, and print the file name, length, first 60 letters and time.
  (`%.60s` prints at most 60 characters.)
- **827–864, Stage 2:**
  - If `-reads` was given: `load_reads`.
  - Otherwise: check the fragment length makes sense (longer than k, not
    longer than the genome), run `simulate_reads`, save to `fragments.txt`,
    and print the seed and settings.
  - Then, either way (lines 851–863): compute and print the number of
    fragments, the shortest and longest, how many contain N, the total letters
    and coverage (total letters ÷ genome length), and the first 3 fragments.
- **866–880, Stage 3:**
  - `count_kmers`.
  - Build the histogram: for every used slot, `hist[count]++`, with counts
    over 100,000 going into the last bucket.
  - Print the number of different chunks, and the histogram for 1–10 and 11+.
- **882–896, Stage 4:**
  - The threshold is `-min` if given, else `auto_threshold`.
  - `filter_kmers` keeps the solid chunks.
  - Print the typical count, threshold, kept and removed.
  - Free the count table and histogram; they're no longer needed.
- **898–913, Stage 5:**
  - `build_graph`.
  - Loop over the nodes to count start-like, end-like and branching nodes,
    then print.
  - (The label says "chunks x 2"; with `-strands 1` it is ×1.)
- **915–943, Stage 6:**
  - `eulerian_walks` fills `order` (sized 2 × edges + 1 to fit the -1
    markers).
  - `build_contigs` turns it into contigs; `qsort` sorts them longest first;
    sum their lengths.
  - Write `contigs.fasta`: for each contig, a `>contig_1 length=...` line and
    its letters.
  - Print the count, longest, total, N50 and a preview of the first 5 (first
    40 letters each, via `snprintf` into `preview`).
- **945–951, Stage 7:** `evaluate`, then the total time.
- **953–963:** free all memory and return 0 (success).

### The demo scripts

**`demo.sh`** (82 lines), run with `bash demo.sh`:
- **7–8:** go to the script's own folder. `CACHE=~/dsa` is a copy location
  inside Linux, because WSL reads files on the Windows C: drive slowly.
- **11–13:** compile `assembler` if it's missing or older than `assembler.c`
  (`-nt` = "newer than").
- **15:** `pause` waits for Enter.
- **18–35:** build the menu: one line per `data/real/*.consensus.fasta`, with
  the method and date from its `.info` file. It shows "ready" if the
  fragments are downloaded, otherwise "downloads first". The last option is
  "Download a new sample by ID". Read the choice.
- **37–43:** turn the choice into a sample ID, or ask for one.
- **45–51:** if the fragments or the answer are missing, run `get_sample.sh`.
  If there's still no official genome, stop (it can't grade without one).
- **54–61, Step 1:** count the fragments (lines ÷ 4) and show the first five
  (`awk 'NR % 4 == 2'` picks every 2nd of 4 lines; `cut -c1-80` shortens
  them).
- **64–70, Step 2:** copy the fragments into the cache, run the assembler
  (`tee` shows the output and saves it to `results/<ID>_vs_consensus.txt`),
  and copy `contigs.fasta` to `data/real/<ID>.contigs.fasta`.
- **73–81, Step 3:** pull the key numbers out of the saved output with `sed`
  and print a short summary.

**`get_sample.sh`** (65 lines), run with `bash get_sample.sh ERR4204296`:
- **14–17:** the ENA web address; go into `data/real`.
- **20–29:** ask ENA's public API for the run's file links, sample ID, lab
  method and date (one line of tab-separated text, split with `cut -f`). Save
  the method and date to `<ID>.info`.
- **32–44:** download the `_1` and `_2` fragment files (the two ends of each
  DNA piece), unzip them on the fly (`gzip -dc`) and join them into
  `<ID>.fastq`. Skipped if the file already exists.
- **47–59:** ask ENA for the "analyses" of that sample. Take COG-UK's
  `SEQUENCE_ASSEMBLY` genome, or ENA's `COVID19_CONSENSUS` if there isn't
  one. Download it as `<ID>.consensus.fasta`. A `#` in the file name has to be
  written `%23` in a web address.
- **61–64:** print a summary.

---

# Part 4: Questions and glossary

### Likely questions

**Why do you cut fragments into even smaller chunks?**
So that finding overlaps becomes an exact hash table lookup instead of
comparing every pair of fragments. Equal-length chunks also make duplicates
merge and let us count them to find typos. Nothing is lost, because chunks
overlap by 30 letters.

**Why k = 31?**
Long enough that almost every 31-letter string appears only once in the genome
(no confusion), short enough that most chunks have no typo, and 31 × 2 bits =
62 bits fits in one 64-bit integer. With k = 15 accuracy drops to 77%.

**How do you know which chunks are typos?**
The genome was read about 700 times, so a real chunk is seen hundreds of times.
A typo creates chunks seen only once or a few times. The histogram shows two
groups, and we cut between them automatically.

**What's the de Bruijn graph?**
Each 31-letter chunk is an edge from its first 30 letters to its last 30
letters. Chunks that overlap by 30 share a node, so they connect automatically.
The genome is a path using every edge once.

**Why an Eulerian path and not a Hamiltonian path?**
The older approach makes each fragment a node and looks for a path visiting
every node once (Hamiltonian path). That problem is NP-complete, which means
there's no known fast algorithm. Making chunks into **edges** turns it into an
Eulerian path, which Hierholzer's algorithm solves in linear time. This is the
key insight of the de Bruijn method.

**What data structures do you use?**
- Hash table (open addressing, linear probing, rehashing)
- Dynamic arrays
- A graph stored as adjacency lists inside arrays
- An explicit stack (Hierholzer)
- A histogram array
- A 2-row DP table (edit distance)
- Bit-packed integers (2-bit encoding)
- `qsort` for sorting

**Where's the data from? Is it real?**
Real sequencing reads of UK COVID patients from March–April 2020, downloaded
from ENA (European Nucleotide Archive), uploaded by COG-UK. You can look up
any sample at `https://www.ebi.ac.uk/ena/browser/view/ERR4204296`. We verified
our downloaded files are byte-for-byte identical to the archive's.

**What are you comparing against?**
COG-UK's official genome for the same patient sample, made by their
professional pipeline. Our assembler never sees it until the scoring step.

**How can a student project get 99.9%?**
We implement the same standard algorithm as professional tools. Virus genomes
are small (30,000 letters) and the data is deep (about 700×), which makes it
much easier than, say, a human genome. What we skip (graph clean-up, local
thresholds, handling repeats) is why we get 14–97 pieces instead of one.

**Why is it in several pieces, not one?**
Uneven coverage (one global threshold deletes real chunks in weakly-read
regions), leftover typo chunks creating forks, and real biology (subgenomic
RNA). With simulated data at 40× coverage it comes back as one piece.

**Does it only work for COVID?**
No. There's nothing COVID-specific in it. Tested on 6 other viruses with
simulated fragments (100% correct on 4 of them) and on real phiX174 fragments
(the whole genome in one piece).

**What would you improve?**
A local (per-region) threshold for uneven coverage, removing tips and bubbles
from the graph before walking, using quality scores, trimming adapters, using
read pairs to resolve repeats, and a circular-genome-aware scorer.

**Time complexity?**
Linear in the input for counting, building and walking: O(total letters) and
O(V + E). Edit distance in scoring is O(n·m) per contig with O(m) memory. A
real sample takes about 2 seconds.

### Glossary

| Term | Meaning |
|---|---|
| **Genome** | An organism's full DNA "text". SARS-CoV-2: 29,903 letters |
| **Base** | One letter: A, C, G or T |
| **Read / fragment** | A short piece of the genome read by the machine (50–151 letters) |
| **Sequencing machine** | Device that reads DNA into text. Ours: Illumina |
| **Coverage** | How many times each position was read on average (about 730×) |
| **Strand** | One of the two strings of the DNA double helix |
| **Reverse complement / mirror** | The same DNA read from the other strand: reversed, A↔T, C↔G |
| **k-mer / chunk** | A substring of length k (31) |
| **Canonical k-mer** | The smaller (as a number) of a chunk and its mirror; used as their shared name |
| **De Bruijn graph** | Graph where each k-mer is an edge from its first k−1 letters to its last k−1 letters |
| **Eulerian path** | A path using every edge exactly once |
| **Hierholzer's algorithm** | Linear-time algorithm to find an Eulerian path, using a stack |
| **Contig** | A rebuilt continuous stretch of genome |
| **N50** | Length-weighted median contig length |
| **Genome fraction** | Percent of the official genome covered by our contigs |
| **Identity** | Percent of our letters that are correct |
| **Edit distance** | Fewest single-letter substitutions, insertions or deletions to turn one string into another |
| **N** | Unknown letter |
| **FASTA** | File format: `>` name line, then letters |
| **FASTQ** | File format for reads: 4 lines each (name, letters, `+`, quality) |
| **ENA** | European Nucleotide Archive: public archive of sequencing data |
| **COG-UK** | COVID-19 Genomics UK Consortium: UK national COVID sequencing project |
| **ERR…** | ID of one sequencing run on ENA |
| **Capture / amplicon** | Two lab methods for boosting virus DNA. Capture gives even coverage; amplicon gives uneven coverage |
| **Consensus / official genome** | The genome COG-UK built for a sample; our answer key |
| **Reference genome** | The standard published genome of a virus (for COVID: the 2020 Wuhan genome, NC_045512.2) |
| **Mutation** | A letter that differs from the reference, for example D614G at position 23403 |
| **Subgenomic RNA** | Shortened copies of virus genes made inside infected cells; they show up as small extra pieces |
| **WSL** | Windows Subsystem for Linux: runs Linux inside Windows |
