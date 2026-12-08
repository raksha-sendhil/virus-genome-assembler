#!/bin/bash
# Downloads one real sequencing run from ENA plus its official genome.
#
# Usage (in WSL):  bash get_sample.sh ERR4204399
#
# Writes:
#   data/real/<run>.fastq             the fragments (both read files joined)
#   data/real/<run>.consensus.fasta   the sample's official genome (the answer)
#   data/real/<run>.info              lab method and collection date

run=$1
if [ -z "$run" ]; then echo "Usage: bash get_sample.sh RUN_ACCESSION"; exit 1; fi

api=https://www.ebi.ac.uk/ena/portal/api
cd "$(dirname "$0")" || exit 1
mkdir -p data/real
cd data/real || exit 1

# 1. Where are the fragment files, which patient sample is this, and how was it made?
info=$(curl -sS "$api/filereport?accession=$run&result=read_run&fields=fastq_ftp,sample_accession,library_strategy,collection_date" | tail -1)
files=$(echo "$info" | cut -f2)
sample=$(echo "$info" | cut -f3)
if [ -z "$files" ]; then echo "No read files found for $run"; exit 1; fi
method=$(echo "$info" | cut -f4)
case "$method" in
    Targeted-Capture) method=capture ;;
    AMPLICON)         method=amplicon ;;
esac
echo "$method $(echo "$info" | cut -f5)" > "$run.info"

# EBI's file server often refuses or drops connections for a while, so every
# file is tried over https, http and ftp, each with several retries.
get() {   # get HOST/PATH OUTPUT
    for proto in https http ftp; do
        curl -fsS --connect-timeout 20 --retry 4 --retry-all-errors --retry-connrefused --retry-delay 3 "$proto://$1" -o "$2" && return 0
        echo "  ($proto failed, trying another way)"
    done
    return 1
}

# 2. Download the fragments and join both read files into one
if [ -s "$run.fastq" ]; then
    echo "Fragments of $run already downloaded."
else
    echo "Downloading fragments of $run ..."
    # Download each file whole (retrying if the connection drops), check it,
    # and only then unpack it, so a broken download never looks finished.
    fetch() {   # fetch URL: append the unpacked file to $run.fastq.part
        get "$1" "$run.gz.part" &&
        gzip -t "$run.gz.part" && gzip -dc "$run.gz.part" >> "$run.fastq.part"
    }
    rm -f "$run.fastq.part" "$run.gz.part"
    ok=1
    for f in $(echo "$files" | tr ';' ' '); do
        case "$f" in
            *_1.fastq.gz|*_2.fastq.gz) fetch "$f" || ok=0 ;;
        esac
    done
    if [ $ok = 1 ] && [ ! -s "$run.fastq.part" ]; then   # single-file run
        fetch "$(echo "$files" | cut -d';' -f1)" || ok=0
    fi
    rm -f "$run.gz.part"
    if [ $ok = 0 ] || [ ! -s "$run.fastq.part" ]; then
        rm -f "$run.fastq.part"
        echo "Download of $run failed (network problem?). Try again."; exit 1
    fi
    mv "$run.fastq.part" "$run.fastq"
fi

# 3. Find the official genome for the same sample (COG-UK assembly if there is one)
if [ ! -s "$run.consensus.fasta" ]; then
    echo "Looking up the official genome of sample $sample ..."
    list=$(curl -sS -G "$api/search" --data-urlencode "result=analysis" \
             --data-urlencode "query=sample_accession=\"$sample\"" \
             --data-urlencode "fields=analysis_type,submitted_ftp")
    answer=$(echo "$list" | awk -F'\t' '$2=="SEQUENCE_ASSEMBLY"{print $3; exit}' | tr ';' '\n' | grep 'fasta.gz$')
    [ -z "$answer" ] && answer=$(echo "$list" | awk -F'\t' '$2=="COVID19_CONSENSUS"{print $3; exit}' | tr ';' '\n' | grep 'fasta.gz$')
    if [ -z "$answer" ]; then
        echo "No official genome found for this sample; compare with data/sars_cov2.fasta instead."
    else
        # '#' must be written %23 in a URL
        if get "${answer//#/%23}" "$run.consensus.gz" && gzip -t "$run.consensus.gz"; then
            gzip -dc "$run.consensus.gz" > "$run.consensus.fasta"
        else
            echo "Could not download the official genome of $run (network problem?)."
        fi
        rm -f "$run.consensus.gz"
    fi
fi

echo
echo "Fragments : data/real/$run.fastq ($(( $(wc -l < "$run.fastq") / 4 )) fragments)"
[ -s "$run.consensus.fasta" ] && echo "Answer    : data/real/$run.consensus.fasta ($(head -1 "$run.consensus.fasta"))"
echo "Method    : $(cat "$run.info")"
