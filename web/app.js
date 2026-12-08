(() => {
  const { samples, toyWalk } = window.ASSEMBLER_DATA;

  const state = {
    mode: 'real',
    sampleKey: 'ERR4204296',
    activeStageIdx: 4, // 05 Build de Bruijn graph
    walkStep: 4,       // 0..6 (4 matches "edge 4 of 6", TT -> TG)
    strands: 2,
    autoMin: true,
    k: 31
  };

  // DOM helpers
  const $ = (id) => document.getElementById(id);

  function getSample() {
    return samples[state.sampleKey];
  }

  // ---- Navigation between pages ----
  function switchPage(pageId) {
    document.querySelectorAll('.nav-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.page === pageId);
    });
    document.querySelectorAll('.page').forEach((p) => {
      p.classList.toggle('active', p.id === `page-${pageId}`);
    });
  }

  document.querySelectorAll('.nav-tab').forEach((btn) => {
    btn.addEventListener('click', () => switchPage(btn.dataset.page));
  });

  $('goto-samples-btn').addEventListener('click', () => switchPage('samples'));

  // ---- Mode toggle (Real / Simulated) ----
  document.querySelectorAll('#mode-toggle .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.mode = btn.dataset.mode;
      document.querySelectorAll('#mode-toggle .seg-btn').forEach((b) => {
        b.classList.toggle('active', b === btn);
      });
      $('sim-params-group').classList.toggle('hidden', state.mode !== 'simulated');
      populateSampleDropdown();
      const firstKey = Object.keys(samples).find((k) => samples[k].mode === state.mode);
      if (firstKey) {
        selectSample(firstKey);
      }
    });
  });

  function populateSampleDropdown() {
    const select = $('sample-select');
    select.innerHTML = '';
    Object.entries(samples)
      .filter(([, s]) => s.mode === state.mode)
      .forEach(([key, s]) => {
        const opt = document.createElement('option');
        opt.value = key;
        opt.textContent = s.id;
        select.appendChild(opt);
      });
    select.value = state.sampleKey;
  }

  $('sample-select').addEventListener('change', (e) => {
    selectSample(e.target.value);
  });

  function selectSample(key) {
    const s = samples[key];
    if (!s) return;
    state.sampleKey = key;
    state.mode = s.mode;
    state.k = s.k;

    // Sync mode toggle
    document.querySelectorAll('#mode-toggle .seg-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.mode === state.mode);
    });
    $('sim-params-group').classList.toggle('hidden', state.mode !== 'simulated');

    populateSampleDropdown();
    $('param-k-val').textContent = state.k;
    $('param-min-val').value = s.minCount;

    renderAll();
  }

  // ---- Parameter controls ----
  document.querySelectorAll('.step-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const delta = Number(btn.dataset.delta);
      state.k = Math.max(3, Math.min(63, state.k + delta));
      $('param-k-val').textContent = state.k;
    });
  });

  $('param-min-auto').addEventListener('click', (e) => {
    state.autoMin = !state.autoMin;
    e.currentTarget.classList.toggle('active', state.autoMin);
    if (state.autoMin) {
      $('param-min-val').value = getSample().minCount;
    }
  });

  $('param-strands-btn').addEventListener('click', (e) => {
    state.strands = state.strands === 2 ? 1 : 2;
    e.currentTarget.textContent = state.strands === 2 ? 'Both (2)' : 'Single (1)';
  });

  // ---- Run assembly animation ----
  $('run-assembly-btn').addEventListener('click', () => {
    const btn = $('run-assembly-btn');
    btn.disabled = true;
    $('header-status-label').textContent = 'Running 7-stage pipeline…';
    let step = 0;
    state.activeStageIdx = 0;
    renderPipelineBar();

    const timer = setInterval(() => {
      step += 1;
      if (step < 7) {
        state.activeStageIdx = step;
        renderPipelineBar();
        updateGraphStageHeader();
      } else {
        clearInterval(timer);
        state.activeStageIdx = 4; // Return focus to Build de Bruijn graph
        renderPipelineBar();
        updateGraphStageHeader();
        $('header-status-label').textContent = `Assembly complete · ${getSample().runtime} s`;
        btn.disabled = false;
      }
    }, 220);
  });

  // ---- Render KPIs & Header ----
  function renderHeaderAndKPIs() {
    const s = getSample();
    $('header-sample-pill').textContent = s.id;
    $('header-status-label').textContent = `Assembly complete · ${s.runtime} s`;

    $('sidebar-sample-meta').textContent = s.meta;
    $('sidebar-reads').textContent = s.reads;
    $('sidebar-coverage').textContent = s.coverage;

    $('kpi-recovered').innerHTML = `${s.recovered}<span class="kpi-unit">%</span>`;
    $('kpi-recovered-sub').textContent = s.recoveredSub;
    $('kpi-identity').innerHTML = `${s.identity}<span class="kpi-unit">%</span>`;
    $('kpi-identity-sub').textContent = s.identitySub;
    $('kpi-contigs').innerHTML = `${s.contigsCount} <span class="kpi-unit-text">pieces</span>`;
    $('kpi-contigs-sub').textContent = `Longest ${s.longest} · N50 ${s.n50}`;
    $('kpi-runtime').innerHTML = `${s.runtime} <span class="kpi-unit-text">s</span>`;
    $('kpi-runtime-sub').textContent = `${s.coverage} coverage`;

    $('g-nodes').textContent = s.graph.nodes;
    $('g-edges').textContent = s.graph.edges;
    $('g-start').textContent = s.graph.start;
    $('g-end').textContent = s.graph.end;
    $('g-branch').textContent = s.graph.branching;
  }

  // ---- Render 7-Stage Pipeline Bar ----
  function renderPipelineBar() {
    const s = getSample();
    const bar = $('pipeline-bar');
    bar.innerHTML = '';

    s.stages.forEach((st, idx) => {
      const btn = document.createElement('button');
      btn.className = `stage-pill${idx === state.activeStageIdx ? ' active' : ''}`;
      btn.innerHTML = `
        <span class="stage-pill-num">${st.num}</span>
        <span class="stage-pill-name">${st.name}</span>
        <span class="stage-pill-time">${st.time}</span>
      `;
      btn.addEventListener('click', () => {
        state.activeStageIdx = idx;
        renderPipelineBar();
        updateGraphStageHeader();
      });
      bar.appendChild(btn);
    });
  }

  function updateGraphStageHeader() {
    const st = getSample().stages[state.activeStageIdx];
    $('graph-stage-num').textContent = st.num;
    $('graph-stage-title').textContent = st.name;
    $('graph-stage-time').textContent = st.time;
  }

  // ---- Render Middle de Bruijn Graph (Toy Walk) ----
  const nodePositions = [
    { x: 65,  y: 145 }, // AC
    { x: 170, y: 112 }, // CG
    { x: 275, y: 78  }, // GT
    { x: 380, y: 122 }, // TT
    { x: 485, y: 88  }, // TG
    { x: 590, y: 122 }, // GC
    { x: 695, y: 158 }  // CA
  ];

  function renderDebruijnGraph() {
    const svg = $('debruijn-svg');
    const step = state.walkStep; // 0..6
    const { nodes, edges, sequence } = toyWalk;

    // Build SVG defs for arrowheads
    let html = `
      <defs>
        <marker id="arrow-visited" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#8b1d41" />
        </marker>
        <marker id="arrow-remaining" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#cbd5e1" />
        </marker>
      </defs>
    `;

    // Draw edges
    edges.forEach((edge, i) => {
      const p1 = nodePositions[i];
      const p2 = nodePositions[i + 1];
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const len = Math.hypot(dx, dy);
      const r = 26;
      const x1 = p1.x + (dx / len) * r;
      const y1 = p1.y + (dy / len) * r;
      const x2 = p2.x - (dx / len) * (r + 5);
      const y2 = p2.y - (dy / len) * (r + 5);

      const isTraversed = i < step;
      const isCurrentEdge = i === step - 1;
      const stroke = isTraversed ? '#8b1d41' : '#cbd5e1';
      const strokeWidth = isCurrentEdge ? 3 : isTraversed ? 2 : 1.5;
      const dash = isTraversed ? '' : 'stroke-dasharray="5 5"';
      const marker = isTraversed ? 'url(#arrow-visited)' : 'url(#arrow-remaining)';

      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2 - 14;

      html += `
        <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"
              stroke="${stroke}" stroke-width="${strokeWidth}" ${dash}
              marker-end="${marker}" />
        <text x="${mx}" y="${my}" text-anchor="middle"
              font-family="JetBrains Mono, monospace" font-size="11.5" font-weight="600"
              fill="${isTraversed ? '#8b1d41' : '#94a3b8'}">${edge.kmer}</text>
      `;
    });

    // Draw nodes
    nodes.forEach((label, i) => {
      const { x, y } = nodePositions[i];
      const currentNodeIdx = Math.min(step, nodes.length - 1);
      // In the screenshot: at step 4 (edge 4 of 6, TTG), TT (index 3) is CURRENT, AC/CG/GT are VISITED, TG/GC/CA are remaining
      const activeNodeIdx = step === 0 ? 0 : step - 1;
      const isCurrent = i === activeNodeIdx;
      const isVisited = i < activeNodeIdx || (step > 0 && i === step);

      let fill = '#f8fafd';
      let stroke = '#cbd5e1';
      let textFill = '#64748b';
      let subLabel = '';

      if (isCurrent) {
        fill = '#8b1d41';
        stroke = '#8b1d41';
        textFill = '#ffffff';
        subLabel = 'CURRENT';
      } else if (isVisited && i < step) {
        fill = '#fce7f0';
        stroke = '#8b1d41';
        textFill = '#1e293b';
        if (i === 0) subLabel = 'VISITED';
      } else if (i === nodes.length - 1 && step < edges.length) {
        subLabel = 'REMAINING';
      }

      html += `
        <g style="cursor:pointer" data-node-idx="${i}">
          <circle cx="${x}" cy="${y}" r="24" fill="${fill}" stroke="${stroke}" stroke-width="2" />
          <text x="${x}" y="${y + 4}" text-anchor="middle"
                font-family="JetBrains Mono, monospace" font-size="13" font-weight="700"
                fill="${textFill}">${label}</text>
          ${subLabel ? `<text x="${x}" y="${y + 42}" text-anchor="middle"
                font-family="Inter, sans-serif" font-size="9.5" font-weight="600" letter-spacing="0.06em"
                fill="${isCurrent ? '#8b1d41' : '#94a3b8'}">${subLabel}</text>` : ''}
        </g>
      `;
    });

    svg.innerHTML = html;

    // Sequence tiles (highlight active 3-mer window)
    const seqContainer = $('seq-tiles');
    seqContainer.innerHTML = '';
    const winStart = Math.max(0, step - 1);
    const winEnd = step === 0 ? -1 : winStart + 2;

    sequence.split('').forEach((ch, idx) => {
      const tile = document.createElement('span');
      const inWin = idx >= winStart && idx <= winEnd;
      const isPast = idx < winStart;
      tile.className = `base-tile${inWin ? ' active' : isPast ? '' : ' dim'}`;
      tile.textContent = ch;
      seqContainer.appendChild(tile);
    });

    // 3-mers pills
    const kmerContainer = $('kmer-pills');
    kmerContainer.innerHTML = '';
    edges.forEach((edge, i) => {
      const pill = document.createElement('button');
      const isActive = i === step - 1;
      const isRemaining = i >= step;
      pill.className = `kmer-pill${isActive ? ' active' : isRemaining ? ' remaining' : ''}`;
      pill.textContent = edge.kmer;
      pill.addEventListener('click', () => {
        state.walkStep = i + 1;
        renderDebruijnGraph();
      });
      kmerContainer.appendChild(pill);
    });

    // Traversal right panel
    const activeEdge = step === 0 ? edges[0] : edges[step - 1];
    $('trav-kmer').textContent = step === 0 ? 'START' : activeEdge.kmer;
    $('trav-arrow').textContent = step === 0 ? `node ${nodes[0]}` : `${activeEdge.from} → ${activeEdge.to}`;
    $('trav-progress').textContent = `edge ${step} of ${edges.length}`;

    // Emitted so far
    const emittedCount = step === 0 ? 2 : step + 2;
    const emittedChars = sequence.slice(0, emittedCount).split('');
    const emittedEl = $('emitted-tiles');
    emittedEl.innerHTML = '';
    emittedChars.forEach((ch, idx) => {
      const tile = document.createElement('span');
      tile.className = `base-tile${idx === emittedChars.length - 1 ? ' active' : ''}`;
      tile.textContent = ch;
      emittedEl.appendChild(tile);
    });

    // Stack (top first)
    const stackEl = $('stack-list');
    stackEl.innerHTML = '';
    if (step === 0) {
      stackEl.innerHTML = '<div class="stack-item">Stack empty — click Next edge</div>';
    } else {
      for (let i = step - 1; i >= 0; i -= 1) {
        const e = edges[i];
        const row = document.createElement('div');
        row.className = `stack-item${i === step - 1 ? ' top' : ''}`;
        row.innerHTML = `<span>${i + 1} &nbsp; ${e.kmer}</span><span>${e.from} → ${e.to}</span>`;
        stackEl.appendChild(row);
      }
    }

    $('prev-edge-btn').disabled = step <= 0;
    $('next-edge-btn').disabled = step >= edges.length;
  }

  $('prev-edge-btn').addEventListener('click', () => {
    if (state.walkStep > 0) {
      state.walkStep -= 1;
      renderDebruijnGraph();
    }
  });

  $('next-edge-btn').addEventListener('click', () => {
    if (state.walkStep < toyWalk.edges.length) {
      state.walkStep += 1;
      renderDebruijnGraph();
    }
  });

  $('reset-walk-btn').addEventListener('click', () => {
    state.walkStep = 0;
    renderDebruijnGraph();
  });

  // ---- Page 2: Samples & Raw Input ----
  function renderSamplesPage() {
    const recList = $('recommended-list');
    const edgeList = $('edge-other-list');
    recList.innerHTML = '';
    edgeList.innerHTML = '';

    Object.entries(samples).forEach(([key, s]) => {
      const row = document.createElement('div');
      row.className = `sample-row${key === state.sampleKey ? ' active' : ''}`;
      row.innerHTML = `
        <div>
          <div class="sample-row-title mono">${s.id} ${s.warning ? `<span class="badge-warn">${s.warning}</span>` : ''}</div>
          <div class="sample-row-sub">${s.meta} · ${s.reads} reads · ${s.coverage}</div>
        </div>
        <span class="badge-soft mono">${s.recovered}%</span>
      `;
      row.addEventListener('click', () => {
        selectSample(key);
        switchPage('dashboard');
      });

      if (s.category === 'recommended') {
        recList.appendChild(row);
      } else {
        edgeList.appendChild(row);
      }
    });

    const cur = getSample();
    $('raw-sample-label').textContent = `${cur.id}.fastq`;
    $('raw-fastq-preview').textContent = cur.rawFastq;
    $('raw-fasta-label').textContent = `${cur.id}.consensus.fasta`;
    $('raw-fasta-preview').textContent = cur.rawFasta;
  }

  $('custom-file-input').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      $('raw-sample-label').textContent = file.name;
      $('raw-fastq-preview').textContent = String(reader.result).slice(0, 1200);
    };
    reader.readAsText(file);
  });

  // ---- Page 3: Alignment & Histogram ----
  function renderAlignmentPage() {
    const s = getSample();
    $('hist-threshold-badge').textContent = `Threshold: min = ${s.minCount}`;
    $('hist-summary-text').textContent = `${s.distinctKmers} distinct ${s.k}-mers · ${s.keptKmers} kept · ${s.removedKmers} removed as typos`;

    const maxCount = Math.max(...s.histogram.map((h) => h.count), 1);
    const chart = $('histogram-chart');
    chart.innerHTML = '';
    s.histogram.forEach((h) => {
      const pct = Math.max(2, Math.round((Math.log10(h.count + 1) / Math.log10(maxCount + 1)) * 100));
      const row = document.createElement('div');
      row.className = 'hist-row';
      row.innerHTML = `
        <span class="mono">${h.label}</span>
        <div class="hist-bar-bg">
          <div class="hist-bar-fill${h.kept ? ' kept' : ''}" style="width: ${pct}%"></div>
        </div>
        <span class="hist-val mono">${h.count.toLocaleString()}</span>
      `;
      chart.appendChild(row);
    });

    $('align-fraction-badge').textContent = `${s.recovered}% recovered`;

    // Genome track
    const trackBox = $('genome-track-box');
    const gapHtml = s.gaps.map((g) => {
      const left = ((g.start / s.refLen) * 100).toFixed(2);
      const width = Math.max(0.6, (g.len / s.refLen) * 100).toFixed(2);
      return `<div class="track-gap" style="left:${left}%;width:${width}%" title="Gap ${g.start}-${g.end} (${g.len} bp)"></div>`;
    }).join('');

    trackBox.innerHTML = `
      <div class="track-scale mono">
        <span>0 bp</span>
        <span>${s.id} (${s.refLen.toLocaleString()} bp)</span>
        <span>${s.refLen.toLocaleString()} bp</span>
      </div>
      <div class="track-bar">
        <div class="track-covered" style="left:0;width:100%"></div>
        ${gapHtml}
      </div>
      <div class="track-scale">
        <span><strong style="color:var(--maroon)">■</strong> Covered by contigs (${s.recovered}%)</span>
        <span><strong style="color:#f59e0b">■</strong> Missing stretch (${s.gaps.length})</span>
      </div>
    `;

    const snpList = $('snp-list');
    snpList.innerHTML = s.snps.length
      ? s.snps.map((snp) => `<span class="diff-chip">${snp}</span>`).join('')
      : '<span class="muted">0 single-letter differences</span>';

    const gapList = $('gap-list');
    gapList.innerHTML = s.gaps.length
      ? s.gaps.map((g) => `<span class="diff-chip">${g.start}–${g.end} (${g.len} bp)</span>`).join('')
      : '<span class="muted">No missing stretches</span>';
  }

  // ---- Page 4: Contigs & Console ----
  function colorizeSeq(seq) {
    return seq.split('').map((ch) => `<span class="base-${ch}">${ch}</span>`).join('');
  }

  function renderContigsPage() {
    const s = getSample();
    $('contigs-count-badge').textContent = `${s.contigsCount} contigs · N50 ${s.n50}`;
    $('console-runtime-label').textContent = `Total time: ${s.runtime} s`;
    $('console-output').textContent = s.consoleLog;

    const list = $('contig-list');
    list.innerHTML = '';
    s.contigs.forEach((c) => {
      const item = document.createElement('div');
      item.className = 'contig-item';
      item.innerHTML = `
        <div class="contig-head">
          <strong class="mono">${c.name}</strong>
          <span class="badge-soft mono">${c.len.toLocaleString()} bp</span>
        </div>
        <div class="contig-seq mono">${colorizeSeq(c.seq)}…</div>
      `;
      list.appendChild(item);
    });
  }

  // ---- Download contigs.fasta & Copy console ----
  $('download-fasta-btn').addEventListener('click', () => {
    const s = getSample();
    const fastaText = s.contigs
      .map((c, idx) => `>${s.id}_contig_${idx + 1} length=${c.len}\n${c.seq}`)
      .join('\n');
    const blob = new Blob([fastaText], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${s.id}_contigs.fasta`;
    a.click();
    URL.revokeObjectURL(url);
  });

  $('copy-console-btn').addEventListener('click', () => {
    navigator.clipboard?.writeText(getSample().consoleLog);
    $('copy-console-btn').textContent = 'Copied!';
    setTimeout(() => {
      $('copy-console-btn').textContent = 'Copy console log';
    }, 1500);
  });

  // ---- Render Everything ----
  function renderAll() {
    renderHeaderAndKPIs();
    renderPipelineBar();
    updateGraphStageHeader();
    renderDebruijnGraph();
    renderSamplesPage();
    renderAlignmentPage();
    renderContigsPage();
  }

  populateSampleDropdown();
  renderAll();
})();
