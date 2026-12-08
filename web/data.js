window.ASSEMBLER_DATA = {
  toyWalk: {
    sequence: 'ACGTTGCA',
    k: 3,
    nodes: ['AC', 'CG', 'GT', 'TT', 'TG', 'GC', 'CA'],
    edges: [
      { kmer: 'ACG', from: 'AC', to: 'CG' },
      { kmer: 'CGT', from: 'CG', to: 'GT' },
      { kmer: 'GTT', from: 'GT', to: 'TT' },
      { kmer: 'TTG', from: 'TT', to: 'TG' },
      { kmer: 'TGC', from: 'TG', to: 'GC' },
      { kmer: 'GCA', from: 'GC', to: 'CA' }
    ]
  },

  samples: {
    ERR4204296: {
      id: 'ERR4204296',
      mode: 'real',
      category: 'recommended',
      meta: 'United Kingdom 2020-03-29',
      reads: '147,184',
      coverage: '730x',
      recovered: '99.97',
      recoveredSub: '29,846 of 29,856 bp',
      identity: '99.87',
      identitySub: '40 diffs in 30,164 bp',
      contigsCount: 17,
      longest: '9,417',
      n50: '7,540',
      runtime: '2.55',
      k: 31,
      minCount: 57,
      refLen: 29903,
      distinctKmers: '1,490,594',
      keptKmers: '29,863',
      removedKmers: '1,460,731',
      graph: { nodes: '59,730', edges: '59,726', start: '30', end: '30', branching: '13' },
      stages: [
        { num: '01', name: 'Load genome', time: '0.003 s' },
        { num: '02', name: 'Load fragments', time: '0.297 s' },
        { num: '03', name: 'Cut k-mers & count', time: '1.160 s' },
        { num: '04', name: 'Filter typos', time: '0.050 s' },
        { num: '05', name: 'Build de Bruijn graph', time: '0.014 s' },
        { num: '06', name: 'Walk graph', time: '0.011 s' },
        { num: '07', name: 'Compare with reference', time: '1.000 s' }
      ],
      histogram: [
        { label: 'N = 1', count: 1127315, kept: false },
        { label: 'N = 2', count: 199581, kept: false },
        { label: 'N = 3', count: 74744, kept: false },
        { label: 'N = 4', count: 29791, kept: false },
        { label: 'N = 5', count: 13475, kept: false },
        { label: 'N = 6', count: 6431, kept: false },
        { label: 'N = 7', count: 3076, kept: false },
        { label: 'N = 8', count: 1742, kept: false },
        { label: 'N = 9', count: 1002, kept: false },
        { label: 'N = 10', count: 573, kept: false },
        { label: 'N = 11+', count: 32864, kept: true }
      ],
      snps: ['25324:C>A'],
      gaps: [
        { start: 7588, end: 7591, len: 4 },
        { start: 29865, end: 29870, len: 6 }
      ],
      contigs: [
        { name: 'Contig 1', len: 9417, seq: 'GAGTACTCAATGGTCTTTGTTCTTTTTTTTGTATGAAAATGCCTTTTTACCTTTTGCTATGGGTATTATTGCTATGTCTGCTTTTGCAATGATGTTTGTCAAACATAAGCATGCATTTCTCTGTTTGTTTTTGTTACCTTCTCTTGCCACTGTAGCTTATTTTAATATGGTCTATATGCCTGCTAGTTGGGTGATGCGTATTATGACATGGTTGGATATGGTTGATACTAGTTTGTCTGGTTTTAAGCTAAAAGACTGTGTTATGTATGCATCAGCTGTAGTGTTACTAATCCTTATGACAG' },
        { name: 'Contig 2', len: 7540, seq: 'CTCTTGTAGATCTGTTCTCTAAACGAACTTTAAAATCTGTGTGGCTGTCACTCGGCTGCATGCTTAGTGCACTCACGCAGTATAATTAATAACTAATTACTGTCGTTGACAGGACACGAGTAACTCGTCTATCTTCTGCAGGCTGCTTACGGTTTCGTCCGTGTTGCAGCCGATCATCAGCACATCTAGGTTTCGTCCGGGTGTGACCGAAAGGTAAGATGGAGAGCCTTGTCCCTGGTTTCAACGAGAAAACACACGTCCAACTCAGTTTGCCTGTTTTACAGGTTCGCGACGTGCTCG' },
        { name: 'Contig 3', len: 4892, seq: 'AGATGCGCAAACAGGTTCATCTAAGTGTGTGTGTTCTGTTATTGATTTATTACTTGATGATTTTGTTGAAATAATAAAATCCCAAGATTTATCTGTAGTTTCTAAGGTTGTCAAAGTGACTATTGACTATACAGAAATTTCATTTATGCTTTGGTGTAAAGATGGCCATGTAGAAACATTTTACCCAAAATTACAATCTAGTCAAGCGTGGCAACCGGGTGTTGCTATGCCTAATCTTTACAAAATGCAAAGAATGCTATTAGAAAAGTGTGACCTTCAAAATTATGGTGATAGTGCAAC' },
        { name: 'Contig 4', len: 3505, seq: 'GGCATTTTCATACAAAAAAAAAGAACAAAGACCATTGAGTACTCTGGACAAAAAGAGTTATAGGTTATCTATTGATACTTATAGTTGTTGGTACTTTGTCTATTGGTCTACTTTGGTTTCAATGATTACACTAGTAATAGAGTCAGCTACAATTGGTTATTGTACTGTTGTAACATTATATGTTGTGTTTTTACTTGGATTTTGTTGTGTTATACCTTTTGCTATCTTGTTTATGAGTTTACCTACTAGAAATTTTGCTATGGTAGCTTGGTATGGTCATCTTAGTTATACTATCAT' },
        { name: 'Contig 5', len: 1610, seq: 'CTCCTAAGAAGCTATTAAAATCACATGGGGATAGCACTACTATTACCTATCAACTTGTGTGTAGGTTTTAGTAGATTGATAGAAAGGCTCTTATGATGTTGCTTTAAGAATGCTTTTAGTTGATGTTAATAGTAGTGTTATTACTTACACTGGTTTTGATTACATGATGTTGGATATGTTAAACTTGGTTATTGTTAGACTAGTGTTAATAGTTGTTACTTTGTAGTAATAATTGTTATGTGACTAGTCATTGTTGATTGATGATGTTGGATATGGTTGATACTAGTTTGTCTGGTTTT' }
      ],
      rawFastq: `@ERR4204296.1 1/1\nGTCAACGACAGTAATTAGTTATTAATTATACTGCGTGAGTGCACTAAGCATGCAGCCGAGTGACAGCCACACAGATTTTAAAGTTCGTTTAGAGAACAGATCTACAAGAGATCGAAAGAGTTGGTTGGTTTGTTACCTGGGAAGGTATAAAC\n+\nFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF\n@ERR4204296.2 2/1\nCCCGGACGAAACCTAGATGTGCTGATGATCGGCTGCAACACGGACGAAACCGTAAGCAGCCTGCAGAAGATAGACGAGTTACTCGTGTCCTGTCAACGACAGTAATTAGTTATTAATTATACTGCGTGAGTGCACTAAGCATGCAGCCGAG\n+\nFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF`,
      rawFasta: `>ERR4204296 consensus (COG-UK)\nNNNNNNNNNNNNNNCCTTCCCAGGTAACAAACCAACCAACTTTCGATCTCTTGTAGATCTGTTCTCTAAACGAACTTTAAAATCTGTGTGGCTGTCACTCGGCTGCATGCTTAGTGCACTCACGCAGTATAATTAATAACTAATTACTGTCGTTGACAGGACACGAGTAACTCGTCTATCTTCTGCAGGCTGCTTACGGTTTCGTCCGTGTTGCAGCCGATCATCAGCACATCTAGGTTTCGTCCGGGTGTGACCGAAAGGTAAGATGGAGAGCCTTGTCCCTGGTTTCAACGAGAAA`,
      consoleLog: `=== Stage 1: Load genome ===
  File          : data/real/ERR4204296.consensus.fasta
  Length        : 29903 letters
  Starts with   : NNNNNNNNNNNNNNCCTTCCCAGGTAACAAACCAACCAACTTTCGATCTCTTGTAGATCT...
  Time          : 0.003 s

=== Stage 2: Load fragments ===
  File          : /home/raksha/dsa/ERR4204296.fastq
  Fragments     : 147184  (lengths 52-151, 199 contain N)
  Letters       : 21832541  (about 730x coverage)
  Time          : 0.297 s

=== Stage 3: Cut fragments into 31-letter chunks and count them ===
  Different chunks : 1490594  (a chunk and its mirror count as one)
  Time          : 1.160 s

=== Stage 4: Remove chunks seen fewer than 57 times (typos) ===
  Typical count of a real chunk : 572
  Threshold     : 57  (automatic: the dip in the histogram)
  Kept          : 29863
  Removed       : 1460731
  Time          : 0.050 s

=== Stage 5: Build de Bruijn graph (both strands) ===
  Nodes (30-letter pieces) : 59730
  Edges (chunks x 2)       : 59726
  Start-like nodes (out > in) : 30
  End-like nodes   (in > out) : 30
  Branching nodes  (out > 1)  : 13
  Time          : 0.014 s

=== Stage 6: Walk the graph (Hierholzer) and spell out contigs ===
  Contigs       : 17  (saved to contigs.fasta)
  Longest       : 9417 letters
  Total length  : 30373 letters
  N50           : 7540
  Time          : 0.011 s

=== Stage 7: Compare with the reference genome ===
  Genome recovered (genome fraction) : 99.97%  (29846 of 29856 letters)
  Letters matching (identity)        : 99.8674%  (40 differences in 30164 letters)
  Single-letter differences          : 1 at genome positions: 25324:C>A
  Missing stretch                    : positions 7588-7591 (4 letters)
  Missing stretch                    : positions 29865-29870 (6 letters)
  Time          : 1.000 s

Total time: 2.547 s`
    },

    ERR4206536: {
      id: 'ERR4206536',
      mode: 'real',
      category: 'recommended',
      meta: 'United Kingdom 2020-03-30',
      reads: '177,574',
      coverage: '882x',
      recovered: '99.93',
      recoveredSub: '29,847 of 29,867 bp',
      identity: '99.94',
      identitySub: '19 diffs in 30,047 bp',
      contigsCount: 14,
      longest: '18,522',
      n50: '18,522',
      runtime: '5.35',
      k: 31,
      minCount: 68,
      refLen: 29903,
      distinctKmers: '1,741,811',
      keptKmers: '29,873',
      removedKmers: '1,711,938',
      graph: { nodes: '59,750', edges: '59,746', start: '26', end: '26', branching: '11' },
      stages: [
        { num: '01', name: 'Load genome', time: '0.005 s' },
        { num: '02', name: 'Load fragments', time: '0.439 s' },
        { num: '03', name: 'Cut k-mers & count', time: '2.431 s' },
        { num: '04', name: 'Filter typos', time: '0.051 s' },
        { num: '05', name: 'Build de Bruijn graph', time: '0.020 s' },
        { num: '06', name: 'Walk graph', time: '0.010 s' },
        { num: '07', name: 'Compare with reference', time: '2.377 s' }
      ],
      histogram: [
        { label: 'N = 1', count: 1301849, kept: false },
        { label: 'N = 2', count: 235145, kept: false },
        { label: 'N = 3', count: 91583, kept: false },
        { label: 'N = 4', count: 39345, kept: false },
        { label: 'N = 5', count: 19132, kept: false },
        { label: 'N = 6', count: 9468, kept: false },
        { label: 'N = 7', count: 5123, kept: false },
        { label: 'N = 8', count: 2737, kept: false },
        { label: 'N = 9', count: 1793, kept: false },
        { label: 'N = 10', count: 1103, kept: false },
        { label: 'N = 11+', count: 34533, kept: true }
      ],
      snps: ['25324:C>A', '26467:G>C', '27377:A>C', '27378:G>T', '27379:A>G', '27382:G>C', '27383:A>T', '27384:T>C'],
      gaps: [
        { start: 14, end: 17, len: 4 },
        { start: 29865, end: 29880, len: 16 }
      ],
      contigs: [
        { name: 'Contig 1', len: 18522, seq: 'CACTGGCTCAGAGTCGTCTTCATCAAATTTGCAGCAGGATACAAGCTATGGAAATTACGCCCAAAGTTGATGCTAATGGTATATTAGATGATAATCAAGATGTAGTTAATGGATATGTACTTGTTGATAATGCTATTACTGGTAGAGATTTTGTAGATAGTGTTAGTATGACTTGTTTAGAAGAAATAGTTACTTGTTATAGTGCTACTAAAGATGATGTTTTTAAAGTTGGTTATGATAAACTTATTGGTTATTGTACTGTTGTAACATTATATGTTGTGTTTTTACTTGGATTTTG' },
        { name: 'Contig 2', len: 6806, seq: 'TCGGCATAGATGCTTTAATTCTAGAATTTGTACTTCTAGTAGTTGTTGGTACTTTGTCTATTGGTCTACTTTGGTTTCAATGATTACACTAGTAATAGAGTCAGCTACAATTGGTTATTGTACTGTTGTAACATTATATGTTGTGTTTTTACTTGGATTTTGTTGTGTTATACCTTTTGCTATCTTGTTTATGAGTTTACCTACTAGAAATTTTGCTATGGTAGCTTGGTATGGTCATCTTAGTTATACTATCAT' },
        { name: 'Contig 3', len: 1610, seq: 'CTCCTAAGAAGCTATTAAAATCACATGGGGATAGCACTACTATTACCTATCAACTTGTGTGTAGGTTTTAGTAGATTGATAGAAAGGCTCTTATGATGTTGCTTTAAGAATGCTTTTAGTTGATGTTAATAGTAGTGTTATTACTTACACTGGTTTTGATTACATGATGTTGGATATGTTAAACTTGGTTATTGTTAGACTAGTGTTAATAGTTGTTACTTTGTAGTAATAATTGTTATGTGACTAGTCATTGTTG' }
      ],
      rawFastq: `@ERR4206536.1 1/1\nGCAGAAGATAGACGAGTTACTCGTGTCCTGTCAACGACAGTAATTAGTTATTAATTATACTGCGTGAGTGCACTAAGCATGCAGCCGAGTGACAGCCACACAGATTTTAAAGTTCGTTTAGAGAACAGATCTACAAGAGATCGAAAGAGTT\n+\nFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF`,
      rawFasta: `>ERR4206536 consensus (COG-UK)\nNNNNNNNNNNNNNACCTTCCCAGGTAACAAACCAACCAACTTTCGATCTCTTGTAGATCTGTTCTCTAAACGAACTTTAAAATCTGTGTGGCTGTCACTCGGCTGCATGCTTAGTGCACTCACGCAGTATAATTAATAACTAATTACTG`,
      consoleLog: `=== Stage 1: Load genome ===
  File          : data/real/ERR4206536.consensus.fasta (29903 letters) | 0.005 s
=== Stage 2: Load fragments ===
  Fragments     : 177574 (882x coverage) | 0.439 s
=== Stage 3: Cut fragments into 31-letter chunks ===
  Different chunks : 1741811 | 2.431 s
=== Stage 4: Filter typos (min = 68) ===
  Kept          : 29873 | Removed : 1711938 | 0.051 s
=== Stage 5: Build de Bruijn graph ===
  Nodes: 59750 | Edges: 59746 | Branching: 11 | 0.020 s
=== Stage 6: Walk graph (Hierholzer) ===
  Contigs: 14 | Longest: 18522 | N50: 18522 | 0.010 s
=== Stage 7: Compare with reference ===
  Genome recovered: 99.93% | Identity: 99.9368% | 2.377 s
Total time: 5.347 s`
    },

    ERR4204399: {
      id: 'ERR4204399',
      mode: 'real',
      category: 'recommended',
      meta: 'United Kingdom 2020-03-28',
      reads: '167,610',
      coverage: '832x',
      recovered: '99.96',
      recoveredSub: '29,845 of 29,858 bp',
      identity: '99.86',
      identitySub: '42 diffs in 30,330 bp',
      contigsCount: 21,
      longest: '7,546',
      n50: '5,407',
      runtime: '4.63',
      k: 31,
      minCount: 63,
      refLen: 29903,
      distinctKmers: '1,656,876',
      keptKmers: '30,016',
      removedKmers: '1,626,860',
      graph: { nodes: '60,024', edges: '60,032', start: '38', end: '38', branching: '23' },
      stages: [
        { num: '01', name: 'Load genome', time: '0.030 s' },
        { num: '02', name: 'Load fragments', time: '1.213 s' },
        { num: '03', name: 'Cut k-mers & count', time: '2.685 s' },
        { num: '04', name: 'Filter typos', time: '0.027 s' },
        { num: '05', name: 'Build de Bruijn graph', time: '0.007 s' },
        { num: '06', name: 'Walk graph', time: '0.120 s' },
        { num: '07', name: 'Compare with reference', time: '0.515 s' }
      ],
      histogram: [
        { label: 'N = 1', count: 1236302, kept: false },
        { label: 'N = 2', count: 228301, kept: false },
        { label: 'N = 3', count: 87771, kept: false },
        { label: 'N = 4', count: 36085, kept: false },
        { label: 'N = 5', count: 16520, kept: false },
        { label: 'N = 6', count: 7837, kept: false },
        { label: 'N = 7', count: 4140, kept: false },
        { label: 'N = 8', count: 2385, kept: false },
        { label: 'N = 9', count: 1373, kept: false },
        { label: 'N = 10', count: 761, kept: false },
        { label: 'N = 11+', count: 35401, kept: true }
      ],
      snps: ['78:T>A', '79:A>T', '25334:G>C', '25826:A>T', '26262:G>A'],
      gaps: [
        { start: 13, end: 14, len: 2 },
        { start: 6845, end: 6853, len: 9 },
        { start: 29869, end: 29870, len: 2 }
      ],
      contigs: [
        { name: 'Contig 1', len: 7546, seq: 'CCCATAAGACAAATACGACTCTGTCAGAGAAATTTTTAAGCATGCATTTCTCTGTTTGTTTTTGTTACCTTCTCTTGCCACTGTAGCTTATTTTAATATGGTCTATATGCCTGCTAGTTGGGTGATGCGTATTATGACATGGTTG' },
        { name: 'Contig 2', len: 6797, seq: 'CTCTTGTAGATCTGTTCTCTAAACGAACTTTAAAATCTGTGTGGCTGTCACTCGGCTGCATGCTTAGTGCACTCACGCAGTATAATTAATAACTAATTACTGTCGTTGACAGGACACGAGTAACTCGTCTATCTTCTGCAGGCTGC' }
      ],
      rawFastq: `@ERR4204399.1 1/1\nCTCGTGTCCTGTCAACGACAGTAATTAGTTATTAATTATACTGCGTGAGTGCACTAAGCATGCAGCCGAGTGACAGCCACACAGATTTTAAAGTTCGTTTAGAGAACAGATCTACAAGAGATCGAAAGAGTTGGTTGGTTTGTTACCTGG\n+\nFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF`,
      rawFasta: `>ERR4204399 consensus (COG-UK)\nNNNNNNNNNNNNTACCTTCCCAGGTAACAAACCAACCAACTTTCGATCTCTTGTAGATCTGTTCTCTAAACGAACTTTAAAATCTGTGTGGCTGTCACTCGGCTGCATGCTTAGTGCACTCACGCAGTATAATTAATAACTAATTACTG`,
      consoleLog: `=== Stage 1..7 Summary for ERR4204399 ===
  Fragments: 167610 (832x coverage)
  Threshold: 63 | Kept: 30016 | Removed: 1626860
  Nodes: 60024 | Edges: 60032 | Contigs: 21 | N50: 5407
  Genome recovered: 99.96% | Identity: 99.8615%
Total time: 4.626 s`
    },

    ERR4240230: {
      id: 'ERR4240230',
      mode: 'real',
      category: 'recommended',
      meta: 'United Kingdom 2020-04-02',
      reads: '259,678',
      coverage: '1052x',
      recovered: '98.25',
      recoveredSub: '29,311 of 29,834 bp',
      identity: '99.99',
      identitySub: '2 diffs in 29,473 bp',
      contigsCount: 14,
      longest: '15,803',
      n50: '15,803',
      runtime: '5.98',
      k: 31,
      minCount: 93,
      refLen: 29871,
      distinctKmers: '370,677',
      keptKmers: '29,246',
      removedKmers: '341,431',
      graph: { nodes: '58,502', edges: '58,492', start: '22', end: '22', branching: '6' },
      stages: [
        { num: '01', name: 'Load genome', time: '0.005 s' },
        { num: '02', name: 'Load fragments', time: '0.683 s' },
        { num: '03', name: 'Cut k-mers & count', time: '1.603 s' },
        { num: '04', name: 'Filter typos', time: '0.014 s' },
        { num: '05', name: 'Build de Bruijn graph', time: '0.024 s' },
        { num: '06', name: 'Walk graph', time: '0.009 s' },
        { num: '07', name: 'Compare with reference', time: '3.634 s' }
      ],
      histogram: [
        { label: 'N = 1', count: 250742, kept: false },
        { label: 'N = 2', count: 78413, kept: false },
        { label: 'N = 3', count: 7243, kept: false },
        { label: 'N = 4', count: 2432, kept: false },
        { label: 'N = 5', count: 803, kept: false },
        { label: 'N = 6', count: 248, kept: false },
        { label: 'N = 7', count: 159, kept: false },
        { label: 'N = 8', count: 157, kept: false },
        { label: 'N = 9', count: 68, kept: false },
        { label: 'N = 10', count: 53, kept: false },
        { label: 'N = 11+', count: 30359, kept: true }
      ],
      snps: [],
      gaps: [
        { start: 19258, end: 19526, len: 269 },
        { start: 22307, end: 22491, len: 185 }
      ],
      contigs: [
        { name: 'Contig 1', len: 15803, seq: 'CCACCATCACAACCAGGCAAGTTAAGGTTAGATAGCACTCAGAGTACTCAATGGTCTTTGTTCTTTTTTTTGTATGAAAATGCCTTTTTACCTTTTGCTATGGGTATTATTGCTATGTCTGCTTTTGCAATGATGTTTGTCAAACAT' },
        { name: 'Contig 2', len: 3925, seq: 'AACAAGTCCTATTTCTGAACATGACTACCAGATTGGTGGTATATTAGATGATAATCAAGATGTAGTTAATGGATATGTACTTGTTGATAATGCTATTACTGGTAGAGATTTTGTAGATAGTGTTAGTATGACTTGTTTAGAAGAAATAG' }
      ],
      rawFastq: `@ERR4240230.1 1/1\nACTTTCGATCTCTTGTAGATCTGTTCTCTAAACGAACTTTAAAATCTGTGTGGCTGTCACTCGGCTGCATGCTTAGTGCACTCACGCAGTATAATTAATAACTAATTACTGTCGTTGACAGGACACGAGTAACTCGTCTATCTTCTGCAG\n+\nFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF`,
      rawFasta: `>ERR4240230 consensus (COG-UK)\nNNNNNNNNNCTTTCGATCTCTTGTAGATCTGTTCTCTAAACGAACTTTAAAATCTGTGTGGCTGTCACTCGGCTGCATGCTTAGTGCACTCACGCAGTATAATTAATAACTAATTACTGTCGTTGACAGGACACGAGTAACTCGTCTATC`,
      consoleLog: `=== Stage 1..7 Summary for ERR4240230 ===
  Fragments: 259678 (1052x coverage)
  Threshold: 93 | Kept: 29246 | Removed: 341431
  Nodes: 58502 | Edges: 58492 | Contigs: 14 | N50: 15803
  Genome recovered: 98.25% | Identity: 99.9932%
Total time: 5.979 s`
    },

    ERR4206015: {
      id: 'ERR4206015',
      mode: 'real',
      category: 'edge',
      warning: 'Uneven coverage',
      meta: 'United Kingdom · Uneven coverage',
      reads: '137,900',
      coverage: '640x',
      recovered: '94.82',
      recoveredSub: '28,310 of 29,856 bp',
      identity: '99.78',
      identitySub: '62 diffs in 28,450 bp',
      contigsCount: 34,
      longest: '4,820',
      n50: '2,910',
      runtime: '3.12',
      k: 31,
      minCount: 52,
      refLen: 29903,
      distinctKmers: '1,310,400',
      keptKmers: '28,410',
      removedKmers: '1,281,990',
      graph: { nodes: '56,820', edges: '56,804', start: '68', end: '68', branching: '19' },
      stages: [
        { num: '01', name: 'Load genome', time: '0.004 s' },
        { num: '02', name: 'Load fragments', time: '0.310 s' },
        { num: '03', name: 'Cut k-mers & count', time: '1.420 s' },
        { num: '04', name: 'Filter typos', time: '0.048 s' },
        { num: '05', name: 'Build de Bruijn graph', time: '0.015 s' },
        { num: '06', name: 'Walk graph', time: '0.014 s' },
        { num: '07', name: 'Compare with reference', time: '1.309 s' }
      ],
      histogram: [
        { label: 'N = 1', count: 980420, kept: false },
        { label: 'N = 2', count: 185210, kept: false },
        { label: 'N = 3', count: 68400, kept: false },
        { label: 'N = 11+', count: 28410, kept: true }
      ],
      snps: ['14408:C>T', '23403:A>G'],
      gaps: [
        { start: 4120, end: 4680, len: 561 },
        { start: 18100, end: 18740, len: 641 }
      ],
      contigs: [
        { name: 'Contig 1', len: 4820, seq: 'ATTAAAGGTTTATACCTTCCCAGGTAACAAACCAACCAACTTTCGATCTCTTGTAGATCTGTTCTCTAAACGAACTTTAAAATCTGTGTGGCTGTCACTCGGCTGCATGCTTAGTGCACTCACGCAGTATAATTAATAACTAATTACT' }
      ],
      rawFastq: `@ERR4206015.1 1/1\nATTAAAGGTTTATACCTTCCCAGGTAACAAACCAACCAACTTTCGATCTCTTGTAGATCTGTTCTCTAAACGAACTTTAAAATCTGTGTGGCTGTCACTCGGCTGCATGCTTAGTGCACTCACGCAGTATAATTAATAACTAATTACTGT\n+\nFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF`,
      rawFasta: `>ERR4206015 consensus (COG-UK)\nATTAAAGGTTTATACCTTCCCAGGTAACAAACCAACCAACTTTCGATCTCTTGTAGATCTGTTCTCTAAACGAACTTTAAAATCTGTGTGGCTGTCACTCGGCTGCATGCTTAGTGCACTCACGCAGTATAATTAATAACTAATTACTGT`,
      consoleLog: `=== Edge Case: ERR4206015 (Uneven coverage) ===
  One global threshold deletes real chunks in weakly read regions.
  Genome recovered: 94.82% | Contigs: 34 | Longest: 4820`
    },

    TOY: {
      id: 'Toy Example',
      mode: 'simulated',
      category: 'other',
      meta: '8-letter ACGTTGCA · k = 3',
      reads: '7',
      coverage: '4x',
      recovered: '100.00',
      recoveredSub: '8 of 8 bp',
      identity: '100.00',
      identitySub: '0 diffs in 8 bp',
      contigsCount: 1,
      longest: '8',
      n50: '8',
      runtime: '0.001',
      k: 3,
      minCount: 2,
      refLen: 8,
      distinctKmers: '9',
      keptKmers: '6',
      removedKmers: '3',
      graph: { nodes: '7', edges: '6', start: '1', end: '1', branching: '0' },
      stages: [
        { num: '01', name: 'Load genome', time: '0.000 s' },
        { num: '02', name: 'Load fragments', time: '0.000 s' },
        { num: '03', name: 'Cut k-mers & count', time: '0.000 s' },
        { num: '04', name: 'Filter typos', time: '0.000 s' },
        { num: '05', name: 'Build de Bruijn graph', time: '0.000 s' },
        { num: '06', name: 'Walk graph', time: '0.000 s' },
        { num: '07', name: 'Compare with reference', time: '0.000 s' }
      ],
      histogram: [
        { label: 'N = 1', count: 3, kept: false },
        { label: 'N = 2', count: 2, kept: true },
        { label: 'N = 3', count: 2, kept: true },
        { label: 'N = 4', count: 2, kept: true }
      ],
      snps: [],
      gaps: [],
      contigs: [{ name: 'Contig 1', len: 8, seq: 'ACGTTGCA' }],
      rawFastq: `ACGTT\nACGTT\nCGTTG\nGTTGC\nTTGCA\nACGAT (typo -> removed)\nTTGCA`,
      rawFasta: `>toy\nACGTTGCA`,
      consoleLog: `=== Toy Example: ./assembler data/toy.fasta -reads data/toy_fragments.txt -k 3 -min 2 -strands 1 ===
  Genome: ACGTTGCA (8 letters)
  Threshold: 2 | Kept: 6 | Removed: 3 (typos)
  Contig 1: 8 letters, ACGTTGCA
  Genome recovered: 100.00% | Identity: 100.0000%
Total time: 0.001 s`
    },

    EBOLA: {
      id: 'Ebola (NC_002549.1)',
      mode: 'simulated',
      category: 'other',
      meta: 'Simulated · seed 42 · 18,959 bp',
      reads: '12,640',
      coverage: '100x',
      recovered: '99.87',
      recoveredSub: '18,934 of 18,959 bp',
      identity: '100.00',
      identitySub: '0 diffs in 18,934 bp',
      contigsCount: 10,
      longest: '6,816',
      n50: '4,210',
      runtime: '0.42',
      k: 31,
      minCount: 10,
      refLen: 18959,
      distinctKmers: '182,400',
      keptKmers: '18,910',
      removedKmers: '163,490',
      graph: { nodes: '37,820', edges: '37,820', start: '18', end: '18', branching: '4' },
      stages: [
        { num: '01', name: 'Load genome', time: '0.002 s' },
        { num: '02', name: 'Load fragments', time: '0.045 s' },
        { num: '03', name: 'Cut k-mers & count', time: '0.190 s' },
        { num: '04', name: 'Filter typos', time: '0.012 s' },
        { num: '05', name: 'Build de Bruijn graph', time: '0.008 s' },
        { num: '06', name: 'Walk graph', time: '0.005 s' },
        { num: '07', name: 'Compare with reference', time: '0.158 s' }
      ],
      histogram: [
        { label: 'N = 1', count: 141200, kept: false },
        { label: 'N = 2', count: 18400, kept: false },
        { label: 'N = 11+', count: 18910, kept: true }
      ],
      snps: [],
      gaps: [{ start: 1, end: 25, len: 25 }],
      contigs: [
        { name: 'Contig 1', len: 6816, seq: 'CGGACACACAAAAAGAAAGAAGAATTTTTAGGATCTTTTGTGTGCGAATAACTATGAGGAAGATTAATAATTTTCCTCTCATTGAAATTTATATCGGAATTTAAATTGAAATTGTTACTGTAATCACACCTGGTTTGTTTCAGAGCCAC' }
      ],
      rawFastq: `@sim_ebola_1\nCGGACACACAAAAAGAAAGAAGAATTTTTAGGATCTTTTGTGTGCGAATAACTATGAGGAAGATTAATAATTTTCCTCTCATTGAAATTTATATCGGAATTTAAATTGAAATTGTTACTGTAATCACACCTGGTTTGTTTCAGAGCCAC\n+\nIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIII`,
      rawFasta: `>NC_002549.1 Zaire ebolavirus, complete genome\nCGGACACACAAAAAGAAAGAAGAATTTTTAGGATCTTTTGTGTGCGAATAACTATGAGGAAGATTAATAATTTTCCTCTCATTGAAATTTATATCGGAATTTAAATTGAAATTGTTACTGTAATCACACCTGGTTTGTTTCAGAGCCAC`,
      consoleLog: `ebola  NC_002549.1  length 18959  contigs 10  longest 6816  fraction 99.87%  identity 100.0000%  junk 1`
    }
  }
};
