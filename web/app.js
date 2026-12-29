(() => {
  const { toyWalk } = window.ASSEMBLER_DATA;

  // catalog:  what each sample is (GET /api/samples)
  // results:  assembler output of runs made in this session (POST /api/run-stream)
  // previews: a sample's input files, for the Samples page (GET /api/preview)
  const catalog = {};
  const results = {};
  const previews = {};

  const STAGES = [
    { num: '01', name: 'Load genome' },
    { num: '02', name: 'Load fragments' },
    { num: '03', name: 'Cut k-mers & count' },
    { num: '04', name: 'Filter typos' },
    { num: '05', name: 'Build de Bruijn graph' },
    { num: '06', name: 'Walk graph' },
    { num: '07', name: 'Compare with reference' }
  ];

  // What each stage does, in plain words (shown while it runs)
  const EXPLAIN = {
    1: 'Reading the official genome (FASTA). It is only used at the very end, to grade the result; stages 2–6 never see it.',
    2: 'Reading the sequencing machine\'s fragments (FASTQ). Where each fragment came from is unknown, some letters are misread, and about half are read from the other DNA strand.',
    '2sim': 'The simulated sequencing machine cuts the genome into random fragments, misreads some letters and flips about half to the other DNA strand.',
    3: 'Sliding a window of k letters along every fragment and counting each k-mer in a hash table. Each k-mer is stored as one 64-bit number (2 bits per letter), and a k-mer and its mirror on the other strand count as one.',
    4: 'K-mers seen only a few times are almost always typos. The threshold is chosen automatically at the dip in the count histogram, and everything seen fewer times is thrown away.',
    5: 'Each kept k-mer becomes an arrow from its first k−1 letters to its last k−1 letters. Overlapping k-mers share nodes, so the arrows join up in genome order: this is the de Bruijn graph.',
    6: 'Hierholzer\'s algorithm walks the graph with a stack, using every arrow exactly once. Wherever the walk breaks (a gap or a fork), the letters so far become one contig.',
    7: 'Only now is the official genome used: each contig is placed on it with a k-mer index and compared letter by letter (edit distance) to compute the scores.'
  };

  const MIN_STAGE_MS = 850;   // each stage stays on screen at least this long

  const state = {
    mode: 'real',
    sampleKey: null,
    view: 'real',            // 'real' (live run + real graph) or 'toy'
    walkStep: 4,             // toy walk position, 0..6
    strands: 2,
    autoMin: true,
    k: 31,
    offline: false,
    running: false,
    phase: '',               // 'download' or 'run' while busy
    stageStatus: Array(7).fill('pending'),
    stageTimes: Array(7).fill(''),
    selectedStage: null
  };

  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const fnum = (n) => Number(n).toLocaleString('en-US');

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

  // ---- Real graph / toy toggle ----
  function setView(view) {
    state.view = view;
    document.querySelectorAll('#view-toggle .seg-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.view === view);
    });
    $('real-view').classList.toggle('hidden', view !== 'real');
    document.querySelector('.graph-card > .graph-metrics').classList.toggle('hidden', view !== 'real');
    $('toy-view').classList.toggle('hidden', view !== 'toy');
    updateGraphHeader();
  }

  document.querySelectorAll('#view-toggle .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => setView(btn.dataset.view));
  });

  function showPanel(name) {
    $('idle-panel').classList.toggle('hidden', name !== 'idle');
    $('live-panel').classList.toggle('hidden', name !== 'live');
    $('graph-panel').classList.toggle('hidden', name !== 'graph');
  }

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
    $('param-min-val').value = d.min ? d.min : '';
    if (d.len) $('param-len-val').value = d.len;
    if (d.err !== undefined) $('param-err-val').value = d.err;
    if (d.cov) $('param-cov-val').value = d.cov;
    if (d.seed !== undefined) $('param-seed-val').value = d.seed;
  }

  async function selectSample(key) {
    const s = catalog[key];
    if (!s) return;
    if (state.running) {          // finish the current run first
      populateSampleDropdown();
      return;
    }
    state.sampleKey = key;
    state.mode = s.mode;
    state.selectedStage = null;

    document.querySelectorAll('#mode-toggle .seg-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.mode === state.mode);
    });
    populateSampleDropdown();
    showSimParams();
    applyDefaults(s);
    $('header-sample-pill').textContent = s.id;
    $('sidebar-sample-meta').textContent = s.meta;

    if (results[key]) {
      renderAll();               // a run of this sample made earlier in this session
    } else {
      renderEmpty();
      setStatus('Ready · press Run assembly');
    }
    loadPreview(key);
  }

  async function loadPreview(key) {
    if (!previews[key]) {
      try {
        previews[key] = await api(`/api/preview/${encodeURIComponent(key)}`);
      } catch {
        return;
      }
    }
    if (state.sampleKey === key) renderSamplesPage();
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
    if (state.autoMin) $('param-min-val').value = '';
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

  // ===================== RUN ASSEMBLY (live) =====================
  // The server streams the assembler's output line by line as the C program
  // prints it. Each stage lights up when its header arrives, its real output
  // scrolls in the log, and the numbers fill in as they are printed. Stages
  // are kept on screen for at least MIN_STAGE_MS so they can be followed; the
  // times shown are the real times the C program measured.
  $('run-assembly-btn').addEventListener('click', () => runAssembly());

  async function runAssembly() {
    if (state.running || !state.sampleKey) return;
    if (state.offline) {
      showNotice('The backend is not running, so assemblies cannot run. Start it with: python3 server.py (in WSL), then open http://localhost:8000', 'error');
      return;
    }
    const s = catalog[state.sampleKey];
    const btn = $('run-assembly-btn');
    state.running = true;
    state.phase = 'run';
    state.selectedStage = null;
    btn.disabled = true;
    hideNotice();
    delete results[s.key];
    renderEmpty();
    setView('real');
    showPanel('live');
    $('live-log').innerHTML = '';
    $('back-to-graph-btn').classList.add('hidden');

    let failedWhile = 'Assembly';
    try {
      if (s.mode === 'real' && s.category !== 'upload' && !s.fastqReady) {
        failedWhile = 'Download';
        state.phase = 'download';
        renderPipelineBar();
        updateGraphHeader('Downloading the fragments', '');
        $('live-explain').textContent = `Downloading the real fragments of ${s.id} from the European Nucleotide Archive (60–100 MB). This happens once per sample; the assembly starts as soon as it is done.`;
        setStatus(`Downloading ${s.id} from ENA (first time only)…`, 'running');
        await api('/api/download', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ key: s.key })
        });
        s.fastqReady = true;
        populateSampleDropdown();
      }

      failedWhile = 'Assembly';
      state.phase = 'run';
      setStatus('Running the assembler…', 'running');
      $('live-explain').textContent = 'Starting the assembler…';
      const result = await streamRun(collectParams());

      results[s.key] = result;
      catalog[s.key].fastqReady = result.fastqReady;
      delete previews[s.key];
      state.running = false;
      if (state.sampleKey === s.key) {
        if (state.autoMin) $('param-min-val').value = result.minCount;
        populateSampleDropdown();
        renderAll(true);
      }
    } catch (err) {
      state.running = false;
      setStatus(`${failedWhile} failed`, 'error');
      state.stageStatus = state.stageStatus.map((st) => (st === 'running' ? 'pending' : st));
      renderPipelineBar();
      const hint = failedWhile === 'Download'
        ? '\n\nEBI\'s file server sometimes refuses connections for a few minutes. Press Run assembly again to retry, or pick a sample that is already downloaded.'
        : '';
      showNotice(`${failedWhile} failed: ${err.message}${hint}`, 'error');
    } finally {
      state.running = false;
      btn.disabled = false;
    }
  }

  async function streamRun(params) {
    const res = await fetch('/api/run-stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params)
    });
    if (!res.ok || !res.body) {
      let msg = `Server returned ${res.status}`;
      try { msg = (await res.json()).error || msg; } catch { /* not JSON */ }
      throw new Error(msg);
    }

    // producer: read the stream and queue one message per line
    const queue = [];
    let done = false;
    let wake = null;
    const push = (m) => { queue.push(m); if (wake) { wake(); wake = null; } };
    const next = async () => {
      while (!queue.length) {
        if (done) return null;
        await new Promise((r) => { wake = r; });
      }
      return queue.shift();
    };
    (async () => {
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = '';
      try {
        for (;;) {
          const { value, done: end } = await reader.read();
          if (end) break;
          buf += decoder.decode(value, { stream: true });
          let i;
          while ((i = buf.indexOf('\n')) >= 0) {
            const line = buf.slice(0, i).trim();
            buf = buf.slice(i + 1);
            if (line) push(JSON.parse(line));
          }
        }
      } catch (e) {
        push({ type: 'error', message: `Connection lost: ${e.message}` });
      }
      done = true;
      if (wake) { wake(); wake = null; }
    })();

    // consumer: show the messages at a pace people can follow
    const live = { stage: 0, stageStart: 0 };
    let result = null;
    let error = null;
    for (let m = await next(); m; m = await next()) {
      if (m.type === 'line') await showLine(m.text, live);
      else if (m.type === 'result') result = m.result;
      else if (m.type === 'error') error = m.message;
    }
    if (error) throw new Error(error);
    if (!result) throw new Error('The assembler stopped without a result.');
    await finishStage(live);
    return result;
  }

  async function finishStage(live) {
    if (!live.stage) return;
    const wait = MIN_STAGE_MS - (performance.now() - live.stageStart);
    if (wait > 0) await sleep(wait);
    state.stageStatus[live.stage - 1] = 'done';
    renderPipelineBar();
  }

  async function showLine(text, live) {
    const header = text.match(/^=== Stage (\d): (.*) ===$/);
    if (header) {
      await finishStage(live);
      live.stage = Number(header[1]);
      live.stageStart = performance.now();
      state.stageStatus[live.stage - 1] = 'running';
      renderPipelineBar();
      const st = STAGES[live.stage - 1];
      updateGraphHeader(st.name, 'running…', st.num);
      const sim = live.stage === 2 && header[2].startsWith('Make');
      $('live-explain').textContent = EXPLAIN[sim ? '2sim' : live.stage];
      appendLog(text, 'log-stage');
      return;
    }

    const time = text.match(/^\s+Time\s+: ([\d.]+) s/);
    if (time && live.stage) state.stageTimes[live.stage - 1] = `${time[1]} s`;
    liveNumbers(text);
    appendLog(text, time ? 'log-time' : '');
    if (text.trim()) await sleep(22);    // lines scroll in rather than appear at once
  }

  function appendLog(text, cls) {
    const log = $('live-log');
    const span = document.createElement('span');
    if (cls) span.className = cls;
    span.textContent = `${text}\n`;
    log.appendChild(span);
    log.scrollTop = log.scrollHeight;
  }

  // Fill in numbers as the C program prints them
  function liveNumbers(text) {
    let m;
    if ((m = text.match(/^\s+Fragments\s+: (\d+)/))) $('sidebar-reads').textContent = fnum(m[1]);
    if ((m = text.match(/about (\d+)x coverage/))) {
      $('sidebar-coverage').textContent = `${m[1]}x`;
      $('kpi-runtime-sub').textContent = `${m[1]}x coverage`;
    }
    if ((m = text.match(/Nodes \(\d+-letter pieces\) : (\d+)/))) $('g-nodes').textContent = fnum(m[1]);
    if ((m = text.match(/Edges \(chunks x 2\)\s+: (\d+)/))) $('g-edges').textContent = fnum(m[1]);
    if ((m = text.match(/Start-like nodes.*: (\d+)/))) $('g-start').textContent = fnum(m[1]);
    if ((m = text.match(/End-like nodes.*: (\d+)/))) $('g-end').textContent = fnum(m[1]);
    if ((m = text.match(/Branching nodes.*: (\d+)/))) $('g-branch').textContent = fnum(m[1]);
    if ((m = text.match(/^\s+Contigs\s+: (\d+)/))) setKpi('kpi-contigs', fnum(m[1]), ' <span class="kpi-unit-text">pieces</span>');
    if ((m = text.match(/genome fraction\) : ([\d.]+)%\s+\((\d+) of (\d+)/))) {
      setKpi('kpi-recovered', m[1], '<span class="kpi-unit">%</span>');
      $('kpi-recovered-sub').textContent = `${fnum(m[2])} of ${fnum(m[3])} bp`;
    }
    if ((m = text.match(/\(identity\)\s+: ([\d.]+)%\s+\((\d+) differences in (\d+)/))) {
      setKpi('kpi-identity', Number(m[1]).toFixed(2), '<span class="kpi-unit">%</span>');
      $('kpi-identity-sub').textContent = `${fnum(m[2])} diffs in ${fnum(m[3])} bp`;
    }
    if ((m = text.match(/^Total time: ([\d.]+) s/))) setKpi('kpi-runtime', Number(m[1]).toFixed(2), ' <span class="kpi-unit-text">s</span>');
  }

  function setKpi(id, value, unitHtml) {
    const el = $(id);
    el.innerHTML = `${esc(value)}${unitHtml}`;
    el.classList.remove('pop');
    void el.offsetWidth;          // restart the animation
    el.classList.add('pop');
  }

  // ===================== STAGE BAR & HEADER =====================
  function renderPipelineBar() {
    const bar = $('pipeline-bar');
    bar.innerHTML = '';
    STAGES.forEach((st, i) => {
      const status = state.stageStatus[i];
      let time = '—';
      if (status === 'running') time = 'running…';
      else if (status === 'done') time = state.stageTimes[i] || 'done';
      else if (state.running && state.phase === 'download') time = 'waiting';
      const cur = catalog[state.sampleKey];
      const name = i === 1 && cur && cur.mode === 'simulated' && !cur.reads ? 'Make fragments' : st.name;
      const btn = document.createElement('button');
      btn.className = `stage-pill ${status}${!state.running && state.selectedStage === i ? ' active' : ''}`;
      btn.innerHTML = `
        <span class="stage-pill-num">${st.num}</span>
        <span class="stage-pill-name">${esc(name)}</span>
        <span class="stage-pill-time">${esc(time)}</span>
      `;
      btn.addEventListener('click', () => showStageDetail(i));
      bar.appendChild(btn);
    });
  }

  function updateGraphHeader(title, time, num) {
    if (state.view === 'toy') {
      $('graph-stage-num').textContent = '05';
      $('graph-stage-title').textContent = 'How a de Bruijn graph is walked';
      $('graph-stage-time').textContent = 'toy example';
      return;
    }
    if (title === undefined) {
      const s = getSample();
      if (state.selectedStage !== null) {
        const st = STAGES[state.selectedStage];
        num = st.num; title = st.name; time = state.stageTimes[state.selectedStage];
      } else if (s) {
        num = '05'; title = 'The real de Bruijn graph of this run'; time = state.stageTimes[4];
      } else {
        num = '—'; title = 'Ready to assemble'; time = '';
      }
    }
    $('graph-stage-num').textContent = num || '—';
    $('graph-stage-title').textContent = title;
    $('graph-stage-time').textContent = time || '';
  }

  // Clicking a stage after a run shows that stage's real output
  function showStageDetail(i) {
    if (state.running) return;
    setView('real');
    state.selectedStage = i;
    const s = getSample();
    $('live-explain').textContent = EXPLAIN[i === 1 && s?.stages?.[1]?.name === 'Make fragments' ? '2sim' : i + 1];
    const log = $('live-log');
    log.innerHTML = '';
    if (s) {
      const sections = s.consoleLog.split(/\n(?==== Stage )/);
      const section = sections.find((sec) => sec.startsWith(`=== Stage ${i + 1}:`)) || '';
      section.split('\n').forEach((line, j) => {
        if (/^Total time/.test(line)) return;
        appendLog(line, j === 0 ? 'log-stage' : (/^\s+Time\s+:/.test(line) ? 'log-time' : ''));
      });
      log.scrollTop = 0;
      $('back-to-graph-btn').classList.remove('hidden');
    } else {
      appendLog('Run an assembly to see the real output of this stage.', 'log-time');
      $('back-to-graph-btn').classList.add('hidden');
    }
    showPanel('live');
    renderPipelineBar();
    updateGraphHeader();
  }

  $('back-to-graph-btn').addEventListener('click', () => {
    state.selectedStage = null;
    showPanel(getSample() ? 'graph' : 'idle');
    renderPipelineBar();
    updateGraphHeader();
  });

  // ===================== EMPTY STATE & RESULTS =====================
  function renderEmpty() {
    state.stageStatus = Array(7).fill('pending');
    state.stageTimes = Array(7).fill('');
    $('kpi-recovered').textContent = '—';
    $('kpi-recovered-sub').textContent = 'share of the real genome rebuilt';
    $('kpi-identity').textContent = '—';
    $('kpi-identity-sub').textContent = 'share of letters that are correct';
    $('kpi-contigs').textContent = '—';
    $('kpi-contigs-sub').textContent = 'rebuilt pieces (fewer is better)';
    $('kpi-runtime').textContent = '—';
    $('kpi-runtime-sub').textContent = 'all 7 stages';
    ['sidebar-reads', 'sidebar-coverage', 'g-nodes', 'g-edges', 'g-start', 'g-end', 'g-branch']
      .forEach((id) => { $(id).textContent = '—'; });
    renderPipelineBar();
    if (!state.running) showPanel('idle');
    updateGraphHeader();

    $('hist-threshold-badge').textContent = 'Threshold: —';
    $('hist-summary-text').textContent = 'Run an assembly to see how often each k-mer was seen.';
    $('histogram-chart').innerHTML = '';
    $('align-fraction-badge').textContent = '—';
    $('genome-track-box').innerHTML = '<div class="empty-note">Run an assembly to see which parts of the genome were rebuilt.</div>';
    $('snp-list').innerHTML = '<span class="muted">—</span>';
    $('gap-list').innerHTML = '<span class="muted">—</span>';
    $('contigs-count-badge').textContent = '—';
    $('contig-list').innerHTML = '<div class="empty-note">Run an assembly to see the rebuilt pieces.</div>';
    $('console-runtime-label').textContent = '—';
    $('console-command').classList.add('hidden');
    $('console-output').textContent = '';
    renderSamplesPage();
  }

  function renderAll(justRan = false) {
    const s = getSample();
    if (!s) return;
    state.stageStatus = Array(7).fill('done');
    state.stageTimes = s.stages.map((st) => st.time);
    renderHeaderAndKPIs(justRan);
    renderPipelineBar();
    state.selectedStage = null;
    showPanel('graph');
    updateGraphHeader();
    drawRealGraph(s.realGraph, justRan);
    renderSamplesPage();
    renderAlignmentPage();
    renderContigsPage();
  }

  function renderHeaderAndKPIs(animate) {
    const s = getSample();
    $('header-sample-pill').textContent = s.id;
    setStatus(`Assembly complete · ${s.runtime} s`);
    $('sidebar-sample-meta').textContent = s.meta;
    $('sidebar-reads').textContent = s.reads;
    $('sidebar-coverage').textContent = s.coverage;

    const kpi = animate ? setKpi : (id, v, u) => { $(id).innerHTML = `${esc(v)}${u}`; };
    kpi('kpi-recovered', s.recovered, '<span class="kpi-unit">%</span>');
    $('kpi-recovered-sub').textContent = s.recoveredSub;
    kpi('kpi-identity', s.identity, '<span class="kpi-unit">%</span>');
    $('kpi-identity-sub').textContent = s.identitySub;
    kpi('kpi-contigs', fnum(s.contigsCount), ' <span class="kpi-unit-text">pieces</span>');
    $('kpi-contigs-sub').textContent = `Longest ${s.longest} · N50 ${s.n50}`;
    kpi('kpi-runtime', s.runtime, ' <span class="kpi-unit-text">s</span>');
    $('kpi-runtime-sub').textContent = `${s.coverage} coverage`;

    $('g-nodes').textContent = s.graph.nodes;
    $('g-edges').textContent = s.graph.edges;
    $('g-start').textContent = s.graph.start;
    $('g-end').textContent = s.graph.end;
    $('g-branch').textContent = s.graph.branching;
  }

  // ===================== THE REAL GRAPH =====================
  // The full graph has tens of thousands of nodes, almost all on straight
  // stretches (one arrow in, one out). The C program (-graph) collapses each
  // straight stretch into one "unitig", keeping every fork and dead end. Here
  // each unitig is a line between two junction dots, coloured by where it
  // lies in the genome; grey dashed lines are not in the genome at all.
  const COLOR_STOPS = [[139, 29, 65], [217, 119, 6], [15, 118, 110], [37, 99, 235]];
  let layoutTimer = null;

  function genomeColor(f) {
    const x = Math.min(0.9999, Math.max(0, f)) * (COLOR_STOPS.length - 1);
    const i = Math.floor(x);
    const t = x - i;
    const [a, b] = [COLOR_STOPS[i], COLOR_STOPS[i + 1]];
    const c = a.map((v, j) => Math.round(v + (b[j] - v) * t));
    return `rgb(${c[0]},${c[1]},${c[2]})`;
  }

  function drawRealGraph(g, animate) {
    const svg = $('real-graph-svg');
    if (layoutTimer) cancelAnimationFrame(layoutTimer);
    svg.innerHTML = '';
    svg.classList.remove('has-hover');
    $('graph-tooltip').classList.add('hidden');
    if (!g || !g.pieces.length) {
      $('real-graph-counts').textContent = '';
      $('real-graph-note').textContent = 'No graph was produced for this run.';
      return;
    }

    const errorsShown = g.shown - g.inGenome;
    $('real-graph-counts').textContent =
      `${fnum(g.total)} stretch${g.total === 1 ? '' : 'es'} · ${fnum(g.inGenome)} found in the genome · ` +
      `${fnum(errorsShown)} not in the genome (error branches)${g.total > g.shown ? ` · ${fnum(g.shown)} longest drawn` : ''}`;
    $('real-graph-note').textContent =
      'Each line is one straight stretch (unitig) of this run\'s real de Bruijn graph: chains of nodes with one arrow in and one out are collapsed into a single line, so every fork and dead end is kept. ' +
      'Both DNA strands are merged, so each stretch appears once. Hover a line for its length, position and letters.' +
      (g.total > g.shown ? ` Showing the ${fnum(g.shown)} longest of ${fnum(g.total)} stretches.` : '');

    const W = 1000;
    const H = 420;
    const maxLen = Math.max(...g.pieces.map((p) => p.len));
    const junctions = new Map();
    const junction = (id) => {
      if (!junctions.has(id)) junctions.set(id, { id, x: 0, y: 0, vx: 0, vy: 0, deg: 0, fsum: 0, fn: 0 });
      return junctions.get(id);
    };

    const pieces = g.pieces.map((p) => {
      const A = junction(p.a);
      const B = junction(p.b);
      A.deg += 1;
      B.deg += 1;
      const placed = p.start !== null;
      if (placed) {
        const fs = p.start / g.genomeLen;
        const fe = p.end / g.genomeLen;
        A.fsum += p.flip ? fe : fs; A.fn += 1;
        B.fsum += p.flip ? fs : fe; B.fn += 1;
      }
      return {
        ...p, A, B, placed,
        // placed stretches are as long as the part of the genome they cover;
        // error branches are short spurs
        rest: placed ? Math.max(18, (p.len / g.genomeLen) * (W - 80)) : 16 + 7 * Math.log(p.len),
        width: 1.6 + 4.2 * (Math.log(p.len) / Math.log(Math.max(maxLen, 3))),
        color: placed ? genomeColor((p.start + p.len / 2) / g.genomeLen) : '#94a3b8'
      };
    });

    // lines between the same two junctions are curved apart (bubbles)
    const pairCount = {};
    pieces.forEach((p) => {
      const key = [p.a, p.b].sort().join('|');
      p.pairIndex = pairCount[key] = (pairCount[key] ?? -1) + 1;
    });
    pieces.forEach((p) => {
      const n = pairCount[[p.a, p.b].sort().join('|')] + 1;
      p.bend = n > 1 ? (p.pairIndex - (n - 1) / 2) * 42 : 0;
    });

    // junctions of placed stretches sit at their genome position (x axis =
    // genome, left = start); error branches hang off wherever they attach
    const nodes = [...junctions.values()];
    const gx = (f) => 40 + f * (W - 80);
    nodes.forEach((n) => {
      n.target = n.fn ? gx(n.fsum / n.fn) : null;
      n.hub = false;
      n.x = n.target ?? gx(Math.random());
      n.y = H / 2 + (Math.random() - 0.5) * (n.fn ? 10 : 60);
    });
    // an unplaced junction where several error stretches meet ("hub") is
    // lifted above the chain, at the average position of what it joins
    nodes.forEach((n) => {
      if (n.target !== null || n.deg < 2) return;
      const xs = pieces.filter((p) => p.A === n || p.B === n)
        .map((p) => (p.A === n ? p.B : p.A).target).filter((x) => x !== null);
      if (!xs.length) return;
      n.target = xs.reduce((a, b) => a + b, 0) / xs.length;
      n.hub = true;
      n.x = n.target;
      n.y = H / 2 - 120;
    });
    // error stretches to a hub, or joining two far-apart places, are drawn faintly
    pieces.forEach((p) => {
      if (!p.placed && (p.A.hub || p.B.hub)) { p.jump = true; return; }
      p.jump = !p.placed && p.A.target !== null && p.B.target !== null &&
        Math.abs(p.A.target - p.B.target) > 60;
      if (p.jump) p.bend = -Math.min(160, 30 + Math.abs(p.A.target - p.B.target) * 0.18);
    });
    pieces.forEach((p) => {        // start a spur next to the junction it hangs from
      if (p.placed) return;
      const anchor = p.A.target !== null ? p.A : p.B.target !== null ? p.B : null;
      const free = anchor === p.A ? p.B : p.A;
      if (anchor && free.target === null) {
        free.x = anchor.x + (Math.random() - 0.5) * 30;
        free.y = anchor.y + (Math.random() < 0.5 ? -1 : 1) * (20 + Math.random() * 30);
      }
    });

    // SVG elements (created once, moved every frame)
    const NS = 'http://www.w3.org/2000/svg';
    const layer = (cls) => { const el = document.createElementNS(NS, 'g'); el.setAttribute('class', cls); svg.appendChild(el); return el; };
    const lineLayer = layer('lines');
    const hitLayer = layer('hits');
    const dotLayer = layer('dots');
    const axisLayer = layer('axis');
    const labelLayer = layer('labels');
    const labelled = new Set(pieces.filter((p) => p.len >= 500).sort((a, b) => b.len - a.len).slice(0, 6));

    pieces.forEach((p) => {
      p.el = document.createElementNS(NS, 'path');
      p.el.setAttribute('class', 'piece');
      p.el.setAttribute('stroke', p.color);
      p.el.setAttribute('stroke-width', p.width.toFixed(2));
      if (!p.placed) p.el.setAttribute('stroke-dasharray', '4 4');
      if (p.jump) {
        p.el.setAttribute('stroke-opacity', '0.4');
        p.el.setAttribute('stroke-width', '1.2');
      }
      lineLayer.appendChild(p.el);
      p.hit = document.createElementNS(NS, 'path');
      p.hit.setAttribute('class', 'piece-hit');
      hitLayer.appendChild(p.hit);
      p.hit.addEventListener('mouseenter', (e) => hoverPiece(p, e, true));
      p.hit.addEventListener('mousemove', (e) => moveTooltip(e));
      p.hit.addEventListener('mouseleave', (e) => hoverPiece(p, e, false));
      if (labelled.has(p)) {
        p.label = document.createElementNS(NS, 'text');
        p.label.setAttribute('class', 'piece-label');
        p.label.setAttribute('text-anchor', 'middle');
        p.label.textContent = `${fnum(p.len)} bp`;
        labelLayer.appendChild(p.label);
      }
    });
    nodes.forEach((n) => {
      n.el = document.createElementNS(NS, 'circle');
      n.el.setAttribute('r', n.deg >= 3 ? 4.5 : n.deg === 1 ? 3 : 3.5);
      n.el.setAttribute('fill', n.deg === 1 ? '#ffffff' : '#475569');
      n.el.setAttribute('stroke', '#475569');
      n.el.setAttribute('stroke-width', '1.5');
      dotLayer.appendChild(n.el);
    });

    function pathFor(p) {
      const { A, B } = p;
      if (A === B) {                      // a stretch that starts and ends at one junction
        const r = 10 + p.width * 2;
        return `M ${A.x} ${A.y} c ${-r} ${-2.2 * r}, ${r} ${-2.2 * r}, 0 0`;
      }
      const mx = (A.x + B.x) / 2;
      const my = (A.y + B.y) / 2;
      const dx = B.x - A.x;
      const dy = B.y - A.y;
      const len = Math.hypot(dx, dy) || 1;
      const cx = mx - (dy / len) * p.bend;
      const cy = my + (dx / len) * p.bend;
      p.mid = { x: (mx + cx) / 2, y: (my + cy) / 2 };
      return `M ${A.x} ${A.y} Q ${cx} ${cy} ${B.x} ${B.y}`;
    }

    function draw() {
      pieces.forEach((p) => {
        const d = pathFor(p);
        p.el.setAttribute('d', d);
        p.hit.setAttribute('d', d);
        if (p.label) {
          const at = p.A === p.B ? { x: p.A.x, y: p.A.y - 30 } : p.mid;
          p.label.setAttribute('x', at.x.toFixed(1));
          p.label.setAttribute('y', (at.y - 7).toFixed(1));
        }
      });
      nodes.forEach((n) => {
        n.el.setAttribute('cx', n.x.toFixed(1));
        n.el.setAttribute('cy', n.y.toFixed(1));
      });
      drawAxis();
      fit();
    }

    // genome-position axis under the graph
    function drawAxis() {
      const y = Math.max(...nodes.map((n) => n.y)) + 34;
      const step = niceStep(g.genomeLen);
      let html = `<line x1="${gx(0)}" y1="${y}" x2="${gx(1)}" y2="${y}" stroke="#cbd5e1" stroke-width="1"/>`;
      for (let v = 0; v <= g.genomeLen; v += step) {
        const x = gx(v / g.genomeLen);
        html += `<line x1="${x}" y1="${y}" x2="${x}" y2="${y + 5}" stroke="#94a3b8"/>` +
          `<text x="${x}" y="${y + 17}" text-anchor="middle" class="axis-label">${fnum(v)}</text>`;
      }
      html += `<text x="${gx(1)}" y="${y + 31}" text-anchor="end" class="axis-label">position in the genome (letters)</text>`;
      axisLayer.innerHTML = html;
    }

    function fit() {
      let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
      nodes.forEach((n) => { x0 = Math.min(x0, n.x); y0 = Math.min(y0, n.y); x1 = Math.max(x1, n.x); y1 = Math.max(y1, n.y); });
      x0 = Math.min(x0, gx(0)); x1 = Math.max(x1, gx(1));
      y1 += 40;                         // room for the axis
      const pad = 30;
      const w = Math.max(x1 - x0 + 2 * pad, 300);
      const h = Math.max(y1 - y0 + 2 * pad, 200);
      svg.setAttribute('viewBox', `${(x0 + x1) / 2 - w / 2} ${(y0 + y1) / 2 - h / 2} ${w} ${h}`);
    }

    // force layout: springs along stretches, junctions push apart, placed
    // junctions are pulled towards their genome position (left to right)
    function tick(alpha) {
      for (let i = 0; i < nodes.length; i += 1) {
        const a = nodes[i];
        for (let j = i + 1; j < nodes.length; j += 1) {
          const b = nodes[j];
          let dx = a.x - b.x;
          let dy = a.y - b.y;
          let d2 = dx * dx + dy * dy;
          if (d2 > 6400) continue;
          if (d2 < 1) { dx = Math.random() - 0.5; dy = Math.random() - 0.5; d2 = 1; }
          const f = (260 / d2) * alpha;
          a.vx += dx * f; a.vy += dy * f;
          b.vx -= dx * f; b.vy -= dy * f;
        }
      }
      pieces.forEach((p) => {
        if (p.A === p.B || p.jump) return;
        const dx = p.B.x - p.A.x;
        const dy = p.B.y - p.A.y;
        const d = Math.hypot(dx, dy) || 1;
        const f = ((d - p.rest) / d) * 0.08 * alpha;
        p.A.vx += dx * f; p.A.vy += dy * f;
        p.B.vx -= dx * f; p.B.vy -= dy * f;
      });
      nodes.forEach((n) => {
        if (n.target !== null) {         // stay at its genome position
          n.x += (n.target - n.x) * 0.35;
          n.vx *= 0.5;
        }
        const homeY = n.hub ? H / 2 - 120 : H / 2;
        n.vy += (homeY - n.y) * (n.target !== null ? 0.05 : 0.004) * alpha;
        n.vx *= 0.82; n.vy *= 0.82;
        n.x += n.vx; n.y += n.vy;
      });
    }

    function niceStep(len) {
      const raw = len / 5;
      const mag = 10 ** Math.floor(Math.log10(raw));
      return [1, 2, 5, 10].map((m) => m * mag).find((v) => v >= raw);
    }

    const TICKS = 280;
    if (!animate) {
      for (let t = 0; t < TICKS; t += 1) tick(1 - t / TICKS);
      draw();
      return;
    }
    let t = 0;
    const frame = () => {
      for (let s = 0; s < 4 && t < TICKS; s += 1, t += 1) tick(1 - t / TICKS);
      draw();
      if (t < TICKS) layoutTimer = requestAnimationFrame(frame);
    };
    draw();
    layoutTimer = requestAnimationFrame(frame);

    function hoverPiece(p, e, on) {
      svg.classList.toggle('has-hover', on);
      p.el.classList.toggle('hover', on);
      const tip = $('graph-tooltip');
      if (!on) { tip.classList.add('hidden'); return; }
      tip.innerHTML = p.placed
        ? `<strong>${fnum(p.len)} letters</strong><br>genome positions ${fnum(p.start + 1)}–${fnum(p.end)}<br><span class="mono">${esc(p.seq)}…</span>`
        : `<strong>${fnum(p.len)} letters</strong> · not found in the genome<br>a branch made of leftover sequencing errors<br><span class="mono">${esc(p.seq)}${p.len > p.seq.length ? '…' : ''}</span>`;
      tip.classList.remove('hidden');
      moveTooltip(e);
    }
  }

  function moveTooltip(e) {
    const tip = $('graph-tooltip');
    const box = $('real-graph-svg').parentElement.getBoundingClientRect();
    let x = e.clientX - box.left + 14;
    const y = e.clientY - box.top + 14;
    if (x + 290 > box.width) x = e.clientX - box.left - 290;
    tip.style.left = `${Math.max(0, x)}px`;
    tip.style.top = `${y}px`;
  }

  // ===================== TOY WALK =====================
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
      // after walking `step` edges the walk stands on node `step`
      const isCurrent = i === step;
      const isVisited = i < step;

      let fill = '#f8fafd';
      let stroke = '#cbd5e1';
      let textFill = '#64748b';
      let subLabel = '';

      if (isCurrent) {
        fill = '#8b1d41';
        stroke = '#8b1d41';
        textFill = '#ffffff';
        subLabel = 'CURRENT';
      } else if (isVisited) {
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

  // ===================== SAMPLES PAGE =====================
  function renderSamplesPage() {
    const recList = $('recommended-list');
    const edgeList = $('edge-other-list');
    recList.innerHTML = '';
    edgeList.innerHTML = '';

    Object.values(catalog).forEach((s) => {
      const r = results[s.key];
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
        <span class="badge-soft mono">${r ? `${esc(r.recovered)}%` : '—'}</span>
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

    const cur = getSample() || previews[state.sampleKey];
    if (!cur) return;
    $('raw-sample-label').textContent = cur.rawFastqName || '—';
    $('raw-fastq-preview').textContent = cur.rawFastq || '';
    $('raw-fasta-label').textContent = cur.rawFastaName || '—';
    $('raw-fasta-preview').textContent = cur.rawFasta || '';
  }

  // Upload your own fragments (FASTQ/FASTA, .gz ok), optionally together with
  // the answer genome (FASTA) so the result can be graded. Select both files
  // at once; without an answer the result is graded against Wuhan-Hu-1.
  async function firstChar(file) {
    if (/\.gz$/i.test(file.name)) return /\.(fastq|fq)\.gz$/i.test(file.name) ? '@' : '?';
    return (await file.slice(0, 1).text()) || '?';
  }

  async function sortUploads(files) {
    if (files.length === 1) return { reads: files[0], answer: null };
    if (files.length !== 2) throw new Error('Select one fragments file, or a fragments file and its answer genome.');
    const looksAnswer = (f) => /answer|consensus|reference|genome/i.test(f.name);
    const [a, b] = files;
    const [ca, cb] = [await firstChar(a), await firstChar(b)];
    if (ca === '@' && cb !== '@') return { reads: a, answer: b };
    if (cb === '@' && ca !== '@') return { reads: b, answer: a };
    if (looksAnswer(a) && !looksAnswer(b)) return { reads: b, answer: a };
    if (looksAnswer(b) && !looksAnswer(a)) return { reads: a, answer: b };
    throw new Error('Could not tell which file is the fragments (FASTQ) and which is the answer genome. Name the answer file *.answer.fasta.');
  }

  async function uploadFile(file, key) {
    const q = `name=${encodeURIComponent(file.name)}${key ? `&key=${encodeURIComponent(key)}` : ''}`;
    return api(`/api/upload?${q}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: file
    });
  }

  $('custom-file-input').addEventListener('change', async (e) => {
    const files = Array.from(e.target.files);
    e.target.value = '';
    if (!files.length || state.running) return;
    if (state.offline) {
      showNotice('Uploading needs the backend. Start it with: python3 server.py (in WSL).', 'error');
      return;
    }
    try {
      const { reads, answer } = await sortUploads(files);
      showNotice(`Uploading ${reads.name} (${(reads.size / 1e6).toFixed(1)} MB)…`, 'info');
      const up = await uploadFile(reads);
      if (answer) {
        showNotice(`Uploading answer genome ${answer.name}…`, 'info');
        await uploadFile(answer, up.key);
      }
      await loadCatalog();
      await selectSample(up.key);
      showNotice(`Uploaded ${up.name}${answer ? ` with answer ${answer.name}` : ' (no answer given: graded against SARS-CoV-2 Wuhan-Hu-1)'}. It is now the active sample: press Run assembly on the Dashboard.`, 'info');
      setStatus('Uploaded · press Run assembly');
    } catch (err) {
      showNotice(`Upload failed: ${err.message}`, 'error');
    }
  });

  // ===================== ALIGNMENT PAGE =====================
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

  // ===================== CONTIGS & CONSOLE PAGE =====================
  function colorizeSeq(seq) {
    return seq.split('').map((ch) => `<span class="base-${ch}">${ch}</span>`).join('');
  }

  function renderContigsPage() {
    const s = getSample();
    const shown = s.contigs.length;
    $('contigs-count-badge').textContent = `${fnum(s.contigsCount)} contigs · N50 ${s.n50}` +
      (s.contigsCount > shown ? ` · showing ${shown}` : '');
    $('console-runtime-label').textContent = `Total time: ${s.runtimeExact || s.runtime} s`;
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
    if (!s || !s.downloadUrl) {
      showNotice('Run an assembly first: the contigs file is made by the run.', 'info');
      return;
    }
    const a = document.createElement('a');
    a.href = s.downloadUrl;
    a.download = `${String(s.id).replace(/[^\w.-]+/g, '_')}_contigs.fasta`;
    document.body.appendChild(a);
    a.click();
    a.remove();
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

  // ===================== START =====================
  async function loadCatalog() {
    const { samples } = await api('/api/samples');
    samples.forEach((s) => { catalog[s.key] = s; });
  }

  async function init() {
    renderDebruijnGraph();
    renderEmpty();
    setView('real');
    try {
      await loadCatalog();
    } catch {
      state.offline = true;
      setStatus('Backend not running', 'error');
      showNotice('The backend is not running, so nothing can be assembled. Start the server in WSL with "python3 server.py" and open http://localhost:8000. The toy example ("How it works") still works.', 'error');
      return;
    }
    const first = catalog.ERR4204296 ? 'ERR4204296' : Object.keys(catalog)[0];
    if (first) await selectSample(first);
  }

  init();
})();
