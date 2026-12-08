# Unseen samples for the upload demo

Four real SARS-CoV-2 samples that the project has never used: they are not in
`data/real/`, and none of our tuning or results were based on them. They come
from the same public source as the main samples: the COG-UK project
(study PRJEB37886) in the European Nucleotide Archive (ENA). All four were
collected in the UK in late 2020 and sequenced with the capture method on
Illumina machines.

For each sample there are two files:

| File | What it is |
|---|---|
| `<run>.fastq.gz` | **Input:** the sequencing machine's fragments (both read files joined, gzip-compressed FASTQ) |
| `<run>.answer.fasta` | **Answer:** the official genome COG-UK published for the same patient sample (FASTA). Used only for grading |

| Sample | Fragments | Collected |
|---|---|---|
| ERR5074457 | 171,172 | 2020-10-07 |
| ERR5069266 | 114,854 | 2020-09-09 |
| ERR5061080 | 116,576 | 2020-09-18 |
| ERR5093671 | 133,514 | 2020-12-18 |

## How to use them in the dashboard

1. Start the dashboard (`python3 server.py` in WSL, open http://localhost:8000).
2. Go to **Samples & Input** and click **+ Upload fragments (+ answer)**.
3. In the file picker select **both** files of one sample at once, e.g.
   `ERR5074457.fastq.gz` and `ERR5074457.answer.fasta` (Ctrl+click).
4. The upload becomes the active sample. Go to **Dashboard** and press
   **Run assembly**. The percentages are computed against the uploaded answer.

If you upload only the `.fastq.gz`, the result is graded against the 2019
Wuhan-Hu-1 reference instead; the percentages are then slightly lower, because
the patient's virus differs from Wuhan-Hu-1 in a few dozen letters.

## Results with default settings (k = 31, automatic threshold)

| Sample | Genome recovered | Letters correct | Contigs | N50 |
|---|---|---|---|---|
| ERR5074457 | 99.53% | 99.99% | 12 | 23,890 |
| ERR5069266 | 99.74% | 99.97% | 12 | 7,431 |
| ERR5061080 | 96.90% | 98.34% | 14 | 25,210 |
| ERR5093671 | 99.98% | 99.93% | 43 | 3,239 |

Same algorithm, never-seen data, similar accuracy to the nine main samples:
the results are not tuned to the samples we developed on.

## Where they came from

From the ENA portal API (https://www.ebi.ac.uk/ena/portal/api): fragments from
`filereport?accession=<run>&result=read_run&fields=fastq_ftp`, and the answer
from the sample's `SEQUENCE_ASSEMBLY` analysis (`result=analysis`).
