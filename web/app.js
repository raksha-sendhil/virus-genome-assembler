(() => {
  const { toyWalk } = window.ASSEMBLER_DATA;

  // catalog: what each sample is (from GET /api/samples)
  // results: the assembler output for each sample (from /api/sample or /api/run)
  const catalog = {};
  const results = {};

  const state = {
    mode: 'real',
    sampleKey: null,
    activeStageIdx: 4, // 05 Build de Bruijn graph
    walkStep: 4,       // 0..6 (toy walk)
    strands: 2,
    autoMin: true,
    k: 31,
    offline: false,    // true when server.py is not running (static demo data)
    running: false,
    loadToken: 0
  };

  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));

  function getSample() {
    const key = state.sampleKey;
    if (!key || !results[key]) return null;
    return { ...catalog[key], ...results[key] };
  }

  // ---- API ----
  async function api(path, options = {}) {
    const res = await fetch(path, options);
    let body;
    try {
      body = await res.json();
    } catch {
      throw new Error(`Server returned ${res.status}`);
    }
    if (!res.ok || body.error) throw new Error(body.error || `Server returned ${res.status}`);
    return body;
  }

  // ---- Status line & notices ----
  function setStatus(text, kind = '') {
    $('header-status-label').textContent = text;
    const el = $('header-status-text');
    el.classList.toggle('running', kind === 'running');
    el.classList.toggle('error', kind === 'error');
  }

  function showNotice(text, kind = '') {
    const n = $('notice');
    n.textContent = text;
    n.className = `notice${kind ? ` ${kind}` : ''}`;
  }

  function hideNotice() {
    $('notice').className = 'notice hidden';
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
      if (state.running) return;
      const mode = btn.dataset.mode;
      const firstKey = Object.keys(catalog).find((k) => catalog[k].mode === mode);
      if (firstKey) selectSample(firstKey);
    });
  });

  function populateSampleDropdown() {
    const select = $('sample-select');
    select.innerHTML = '';
    Object.values(catalog)
      .filter((s) => s.mode === state.mode)
      .forEach((s) => {
        const opt = document.createElement('option');
        opt.value = s.key;
        opt.textContent = s.id + (s.mode === 'real' && !s.fastqReady ? '  (downloads on run)' : '');
        select.appendChild(opt);
      });
    select.value = state.sampleKey;
  }

  $('sample-select').addEventListener('change', (e) => {
    selectSample(e.target.value);
  });

  function showSimParams() {
    const s = catalog[state.sampleKey];
    // the toy example uses its own fixed fragments, so there is nothing to simulate
    const show = s && s.mode === 'simulated' && !s.reads;
    $('sim-params-group').classList.toggle('hidden', !show);
  }

  function applyDefaults(s) {
    const d = s.defaults || {};
    state.k = d.k ?? 31;
    state.strands = d.strands ?? 2;
    state.autoMin = !d.min;
    $('param-k-val').textContent = state.k;
    $('param-strands-btn').textContent = state.strands === 2 ? 'Both (2)' : 'Single (1)';
    $('param-min-auto').classList.toggle('active', state.autoMin);
    if (d.min) $('param-min-val').value = d.min;
    if (d.len) $('param-len-val').value = d.len;
    if (d.err !== undefined) $('param-err-val').value = d.err;
    if (d.cov) $('param-cov-val').value = d.cov;
    if (d.seed !== undefined) $('param-seed-val').value = d.seed;
  }

  async function selectSample(key) {
    const s = catalog[key];
    if (!s) return;
    state.sampleKey = key;
    state.mode = s.mode;

    document.querySelectorAll('#mode-toggle .seg-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.mode === state.mode);
    });
    populateSampleDropdown();
    showSimParams();
    applyDefaults(s);
    $('header-sample-pill').textContent = s.id;

    if (results[key]) {
      renderAll();
      return;
    }

    // First time this sample is opened: ask the server for its default result
    const token = ++state.loadToken;
    setStatus(`Loading ${s.id}…`, 'running');
    renderSamplesPage();
    try {
      const r = await api(`/api/sample/${encodeURIComponent(key)}`);
      results[key] = r;
      if (token !== state.loadToken) return; // user picked another sample meanwhile
      hideNotice();
      renderAll();
    } catch (err) {
      if (token !== state.loadToken) return;
      setStatus('Could not load sample', 'error');
      showNotice(`Could not load ${s.id}: ${err.message}`, 'error');
    }
  }

  // ---- Parameter controls ----
  document.querySelectorAll('.step-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const delta = Number(btn.dataset.delta);
      state.k = Math.max(3, Math.min(31, state.k + delta));
      $('param-k-val').textContent = state.k;
    });
  });

  $('param-min-auto').addEventListener('click', (e) => {
    state.autoMin = !state.autoMin;
    e.currentTarget.classList.toggle('active', state.autoMin);
    const s = getSample();
    if (state.autoMin && s) $('param-min-val').value = s.minCount;
  });

  $('param-min-val').addEventListener('input', () => {
    state.autoMin = false;
    $('param-min-auto').classList.remove('active');
  });

  $('param-strands-btn').addEventListener('click', (e) => {
    state.strands = state.strands === 2 ? 1 : 2;
    e.currentTarget.textContent = state.strands === 2 ? 'Both (2)' : 'Single (1)';
  });

  function collectParams() {
    const params = {
      key: state.sampleKey,
      k: state.k,
      strands: state.strands,
      min: state.autoMin ? 0 : Math.max(1, Number($('param-min-val').value) || 1)
    };
    if (catalog[state.sampleKey]?.mode === 'simulated') {
      params.len = Number($('param-len-val').value) || 100;
      params.err = Number($('param-err-val').value) || 0;
      params.cov = Number($('param-cov-val').value) || 20;
      params.seed = Number($('param-seed-val').value) || 0;
    }
    return params;
  }

  // ---- Run assembly (real run through server.py) ----
  $('run-assembly-btn').addEventListener('click', async () => {
    if (state.running || !state.sampleKey) return;
    if (state.offline) {
      showNotice('The backend is not running, so assemblies cannot run. Start it with: python3 server.py (in WSL), then open http://localhost:8000', 'error');
      return;
    }
    const s = catalog[state.sampleKey];
    const btn = $('run-assembly-btn');
    state.running = true;
    btn.disabled = true;

    const needsDownload = s.mode === 'real' && !s.fastqReady;
    setStatus(needsDownload
      ? `Downloading ${s.id} from ENA (first time only, 60-100 MB)…`
      : 'Running 7-stage pipeline…', 'running');
    if (needsDownload) {
      showNotice(`Downloading the real fragments of ${s.id} from the European Nucleotide Archive. This happens once per sample and can take a minute or two; later runs start immediately.`, 'info');
    }

    // Light up the stages one by one while the assembler works
    let step = 0;
    state.activeStageIdx = 0;
    if (getSample()) renderPipelineBar();
    const timer = setInterval(() => {
      if (!getSample()) return;
      step = (step + 1) % 7;
      state.activeStageIdx = step;
      renderPipelineBar();
      updateGraphStageHeader();
    }, 350);

    try {
      const r = await api('/api/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(collectParams())
      });
      results[s.key] = r;
      catalog[s.key].fastqReady = r.fastqReady;
      clearInterval(timer);
      state.activeStageIdx = 4;
      hideNotice();
      if (state.sampleKey === s.key) {
        if (state.autoMin) $('param-min-val').value = r.minCount;
        renderAll();
        populateSampleDropdown();
      }
    } catch (err) {
      clearInterval(timer);
      state.activeStageIdx = 4;
      if (getSample()) renderPipelineBar();
      setStatus('Run failed', 'error');
      showNotice(`Assembly failed: ${err.message}`, 'error');
    } finally {
      state.running = false;
      btn.disabled = false;
    }
  });

  // ---- Render KPIs & Header ----
  function renderHeaderAndKPIs() {
    const s = getSample();
    $('header-sample-pill').textContent = s.id;
    setStatus(s.source === 'saved'
      ? `Saved run · ${s.runtime} s (press Run assembly for a live run)`
      : `Assembly complete · ${s.runtime} s`);

    $('sidebar-sample-meta').textContent = s.meta;
    $('sidebar-reads').textContent = s.reads;
    $('sidebar-coverage').textContent = s.coverage;

    $('kpi-recovered').innerHTML = `${esc(s.recovered)}<span class="kpi-unit">%</span>`;
    $('kpi-recovered-sub').textContent = s.recoveredSub;
    $('kpi-identity').innerHTML = `${esc(s.identity)}<span class="kpi-unit">%</span>`;
    $('kpi-identity-sub').textContent = s.identitySub;
    $('kpi-contigs').innerHTML = `${esc(s.contigsCount)} <span class="kpi-unit-text">pieces</span>`;
    $('kpi-contigs-sub').textContent = `Longest ${s.longest} · N50 ${s.n50}`;
    $('kpi-runtime').innerHTML = `${esc(s.runtime)} <span class="kpi-unit-text">s</span>`;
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
        <span class="stage-pill-num">${esc(st.num)}</span>
        <span class="stage-pill-name">${esc(st.name)}</span>
        <span class="stage-pill-time">${state.running ? '…' : esc(st.time)}</span>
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
    $('graph-stage-time').textContent = state.running ? 'running…' : st.time;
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

    nodes.forEach((label, i) => {
      const { x, y } = nodePositions[i];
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

    const activeEdge = step === 0 ? edges[0] : edges[step - 1];
    $('trav-kmer').textContent = step === 0 ? 'START' : activeEdge.kmer;
    $('trav-arrow').textContent = step === 0 ? `node ${nodes[0]}` : `${activeEdge.from} → ${activeEdge.to}`;
    $('trav-progress').textContent = `edge ${step} of ${edges.length}`;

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

    Object.values(catalog).forEach((s) => {
      const r = results[s.key];
      const recovered = r?.recovered ?? s.saved?.recovered;
      let sub;
      if (r) {
        sub = `${s.meta} · ${r.reads} reads · ${r.coverage}`;
      } else if (s.mode === 'real' && s.category !== 'upload') {
        sub = `${s.meta} · ${s.fastqReady ? 'fragments downloaded' : 'downloads on first run'}`;
      } else {
        sub = s.meta;
      }
      const row = document.createElement('div');
      row.className = `sample-row${s.key === state.sampleKey ? ' active' : ''}`;
      row.innerHTML = `
        <div>
          <div class="sample-row-title mono">${esc(s.id)} ${s.warning ? `<span class="badge-warn">${esc(s.warning)}</span>` : ''}</div>
          <div class="sample-row-sub">${esc(sub)}</div>
        </div>
        <span class="badge-soft mono">${recovered ? `${esc(recovered)}%` : '—'}</span>
      `;
      row.addEventListener('click', () => {
        if (state.running) return;
        selectSample(s.key);
        switchPage('dashboard');
      });

      if (s.category === 'recommended') {
        recList.appendChild(row);
      } else {
        edgeList.appendChild(row);
      }
    });

    const cur = getSample();
    if (!cur) return;
    $('raw-sample-label').textContent = cur.rawFastqName || `${cur.id}.fastq`;
    $('raw-fastq-preview').textContent = cur.rawFastq || '';
    $('raw-fasta-label').textContent = cur.rawFastaName || `${cur.id}.fasta`;
    $('raw-fasta-preview').textContent = cur.rawFasta || '';
  }

  // Upload your own fragments: they are assembled and graded against SARS-CoV-2 Wuhan-Hu-1
  $('custom-file-input').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    if (state.offline) {
      showNotice('Uploading needs the backend. Start it with: python3 server.py (in WSL).', 'error');
      return;
    }
    showNotice(`Uploading ${file.name} (${(file.size / 1e6).toFixed(1)} MB)…`, 'info');
    try {
      const up = await api(`/api/upload?name=${encodeURIComponent(file.name)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: file
      });
      await loadCatalog();
      state.sampleKey = up.key;
      const s = catalog[up.key];
      state.mode = s.mode;
      populateSampleDropdown();
      showSimParams();
      applyDefaults(s);
      $('header-sample-pill').textContent = s.id;
      $('raw-sample-label').textContent = up.name;
      $('raw-fastq-preview').textContent = up.preview;
      renderSamplesPage();
      showNotice(`Uploaded ${up.name}. It is now the active sample: press Run assembly on the Dashboard to rebuild it (graded against SARS-CoV-2 Wuhan-Hu-1).`, 'info');
      setStatus('Uploaded · press Run assembly');
    } catch (err) {
      showNotice(`Upload failed: ${err.message}`, 'error');
    }
  });

  // ---- Page 3: Alignment & Histogram ----
  function renderAlignmentPage() {
    const s = getSample();
    $('hist-threshold-badge').textContent = `Threshold: min = ${s.minCount}${s.autoMin ? ' (auto)' : ''}`;
    $('hist-summary-text').textContent = `${s.distinctKmers} distinct ${s.k}-mers · ${s.keptKmers} kept · ${s.removedKmers} removed as typos`;

    const maxCount = Math.max(...s.histogram.map((h) => h.count), 1);
    const chart = $('histogram-chart');
    chart.innerHTML = '';
    s.histogram.forEach((h) => {
      const pct = h.count ? Math.max(2, Math.round((Math.log10(h.count + 1) / Math.log10(maxCount + 1)) * 100)) : 0;
      const row = document.createElement('div');
      row.className = 'hist-row';
      row.innerHTML = `
        <span class="mono">${esc(h.label)}</span>
        <div class="hist-bar-bg">
          <div class="hist-bar-fill${h.kept ? ' kept' : ''}" style="width: ${pct}%"></div>
        </div>
        <span class="hist-val mono">${h.count.toLocaleString()}</span>
      `;
      chart.appendChild(row);
    });

    $('align-fraction-badge').textContent = `${s.recovered}% recovered`;

    const refLen = s.refLen || 1;
    const trackBox = $('genome-track-box');
    const gapHtml = s.gaps.map((g) => {
      const left = (((g.start - 1) / refLen) * 100).toFixed(2);
      const width = Math.max(0.6, (g.len / refLen) * 100).toFixed(2);
      return `<div class="track-gap" style="left:${left}%;width:${width}%" title="Gap ${g.start}-${g.end} (${g.len} bp)"></div>`;
    }).join('');
    const totalGaps = s.gaps.length + (s.gapsMore || 0);

    trackBox.innerHTML = `
      <div class="track-scale mono">
        <span>1 bp</span>
        <span>${esc(s.id)} (${refLen.toLocaleString()} bp)</span>
        <span>${refLen.toLocaleString()} bp</span>
      </div>
      <div class="track-bar">
        <div class="track-covered" style="left:0;width:100%"></div>
        ${gapHtml}
      </div>
      <div class="track-scale">
        <span><strong style="color:var(--maroon)">■</strong> Covered by contigs (${esc(s.recovered)}%)</span>
        <span><strong style="color:#f59e0b">■</strong> Missing stretch (${totalGaps}${s.gapsMore ? `, first ${s.gaps.length} drawn` : ''})</span>
      </div>
    `;

    const extraSnps = (s.snpCount || 0) - s.snps.length;
    const snpList = $('snp-list');
    snpList.innerHTML = s.snps.length
      ? s.snps.map((snp) => `<span class="diff-chip">${esc(snp)}</span>`).join('') +
        (extraSnps > 0 ? `<span class="diff-chip">+${extraSnps} more</span>` : '')
      : '<span class="muted">0 single-letter differences</span>';

    const gapList = $('gap-list');
    gapList.innerHTML = s.gaps.length
      ? s.gaps.map((g) => `<span class="diff-chip">${g.start}–${g.end} (${g.len} bp)</span>`).join('') +
        (s.gapsMore ? `<span class="diff-chip">+${s.gapsMore} more</span>` : '')
      : '<span class="muted">No missing stretches</span>';
  }

  // ---- Page 4: Contigs & Console ----
  function colorizeSeq(seq) {
    return seq.split('').map((ch) => `<span class="base-${ch}">${ch}</span>`).join('');
  }

  function renderContigsPage() {
    const s = getSample();
    const shown = s.contigs.length;
    $('contigs-count-badge').textContent = `${s.contigsCount} contigs · N50 ${s.n50}` +
      (s.contigsCount > shown ? ` · showing ${shown}` : '');
    $('console-runtime-label').textContent = `Total time: ${s.runtimeExact || s.runtime} s` +
      (s.source === 'saved' ? ` · saved in ${s.savedFile}` : '');
    $('console-command').textContent = s.command ? `$ ${s.command}` : '';
    $('console-command').classList.toggle('hidden', !s.command);
    $('console-output').textContent = s.consoleLog;

    const list = $('contig-list');
    list.innerHTML = '';
    s.contigs.forEach((c) => {
      const item = document.createElement('div');
      item.className = 'contig-item';
      item.innerHTML = `
        <div class="contig-head">
          <strong class="mono">${esc(c.name)}</strong>
          <span class="badge-soft mono">${c.len.toLocaleString()} bp</span>
        </div>
        <div class="contig-seq mono">${colorizeSeq(c.seq)}${c.len > c.seq.length ? '…' : ''}</div>
      `;
      list.appendChild(item);
    });
  }

  // ---- Download contigs.fasta & Copy console ----
  $('download-fasta-btn').addEventListener('click', () => {
    const s = getSample();
    if (!s) return;
    const a = document.createElement('a');
    let url = s.downloadUrl;
    let made = false;
    if (!url) {
      const fastaText = s.contigs
        .map((c, idx) => `>${s.id}_contig_${idx + 1} length=${c.len}\n${c.seq}`)
        .join('\n');
      url = URL.createObjectURL(new Blob([fastaText], { type: 'text/plain' }));
      made = true;
    }
    a.href = url;
    a.download = `${String(s.id).replace(/[^\w.-]+/g, '_')}_contigs.fasta`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    if (made) URL.revokeObjectURL(url);
  });

  $('copy-console-btn').addEventListener('click', () => {
    const s = getSample();
    if (!s) return;
    navigator.clipboard?.writeText(s.consoleLog);
    $('copy-console-btn').textContent = 'Copied!';
    setTimeout(() => {
      $('copy-console-btn').textContent = 'Copy console log';
    }, 1500);
  });

  // ---- Render Everything ----
  function renderAll() {
    if (!getSample()) return;
    renderHeaderAndKPIs();
    renderPipelineBar();
    updateGraphStageHeader();
    renderSamplesPage();
    renderAlignmentPage();
    renderContigsPage();
  }

  async function loadCatalog() {
    const { samples } = await api('/api/samples');
    samples.forEach((s) => { catalog[s.key] = s; });
  }

  // Without server.py (e.g. index.html opened directly), fall back to the
  // example numbers in data.js so the page still shows something.
  function useOfflineData() {
    state.offline = true;
    Object.entries(window.ASSEMBLER_DATA.samples).forEach(([key, s]) => {
      catalog[key] = { ...s, key, fastqReady: true, defaults: { k: s.k, min: 0, strands: 2 } };
      results[key] = { ...s, source: 'offline' };
    });
    showNotice('Backend not running: showing example data only. To run the real assembler, start the server in WSL with "python3 server.py" and open http://localhost:8000', 'error');
  }

  async function init() {
    renderDebruijnGraph();
    try {
      await loadCatalog();
    } catch {
      useOfflineData();
    }
    const first = catalog.ERR4204296 ? 'ERR4204296' : Object.keys(catalog)[0];
    if (first) await selectSample(first);
  }

  init();
})();
