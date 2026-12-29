// Marker Studio 3000 Interactive CAD/CAM Workspace
// Self-contained ES module mounting inside ENG 3000 -> Marker Studio.

import * as ME from './marker-engine.js';

const STORAGE_KEY = 'aguscad:marker3000:v1';
const MAX_IMPORT_BYTES = 10 * 1024 * 1024;

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function stripDangerousKeys(val) {
  if (Array.isArray(val)) return val.map(stripDangerousKeys);
  if (val && typeof val === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(val)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      out[k] = stripDangerousKeys(v);
    }
    return out;
  }
  return val;
}

function safeJsonParse(raw) {
  return stripDangerousKeys(JSON.parse(raw));
}

function loadProjectFromStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw || raw.length > MAX_IMPORT_BYTES) return null;
    const parsed = safeJsonParse(raw);
    if (parsed && Array.isArray(parsed.patterns) && parsed.fabric) {
      return ME.createDefaultMarkerProject(parsed);
    }
  } catch {}
  return null;
}

function saveProjectToStorage(project) {
  try {
    project.updatedAt = new Date().toISOString();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(project));
  } catch {}
}

function injectStyles() {
  if (document.getElementById('ms3000-styles')) return;
  const st = document.createElement('style');
  st.id = 'ms3000-styles';
  st.textContent = `
.ms3-root{display:flex;flex-direction:column;height:calc(100vh - 185px);min-height:600px;background:#1e242b;color:#e5e9f0;border:1px solid #374151;border-radius:8px;overflow:hidden;font:12px/1.35 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;user-select:none}
.ms3-root.ms3-fullscreen{position:fixed;inset:0;z-index:900;height:100vh;border-radius:0;border:none}
.ms3-menubar{display:flex;align-items:center;gap:2px;background:#15191e;border-bottom:1px solid #2e3640;padding:2px 8px;height:28px;flex-shrink:0}
.ms3-brand{font-weight:700;font-size:11.5px;color:#38bdf8;margin-right:10px;letter-spacing:.03em;white-space:nowrap}
.ms3-menu-wrap{position:relative}
.ms3-menu-btn{background:transparent;border:1px solid transparent;color:#d8dee9;font-size:11.5px;padding:3px 8px;border-radius:3px;cursor:pointer}
.ms3-menu-btn:hover,.ms3-menu-btn.open{background:#2a333e;border-color:#434f5e;color:#fff}
.ms3-menu-dd{position:absolute;top:100%;left:0;z-index:99;min-width:190px;background:#1c2229;border:1px solid #434f5e;border-radius:4px;box-shadow:0 8px 24px rgba(0,0,0,.55);padding:4px 0}
.ms3-menu-dd button{display:flex;width:100%;justify-content:space-between;align-items:center;background:transparent;border:0;color:#e5e9f0;font-size:11.5px;padding:5px 12px;cursor:pointer;text-align:left}
.ms3-menu-dd button:hover{background:#0284c7;color:#fff}
.ms3-menu-sep{height:1px;background:#2e3640;margin:3px 0}
.ms3-toolbar{display:flex;flex-wrap:wrap;align-items:center;gap:3px;background:#232a33;border-bottom:1px solid #374151;padding:4px 8px;flex-shrink:0}
.ms3-tb-sep{width:1px;height:20px;background:#3b4654;margin:0 3px}
.ms3-btn{display:inline-flex;align-items:center;gap:4px;background:#2c3540;border:1px solid #434f5e;color:#e5e9f0;font-size:11px;padding:3px 7px;border-radius:3px;cursor:pointer;white-space:nowrap;height:24px}
.ms3-btn:hover:not(:disabled){background:#384452;border-color:#64748b}
.ms3-btn.on{background:#0284c7;border-color:#38bdf8;color:#fff}
.ms3-btn.primary{background:#0369a1;border-color:#38bdf8;color:#fff;font-weight:600}
.ms3-btn.primary:hover:not(:disabled){background:#0284c7}
.ms3-btn.warn{background:#7c2d12;border-color:#ea580c;color:#ffedd5}
.ms3-btn:disabled{opacity:.42;cursor:not-allowed}
.ms3-sel{background:#181d24;border:1px solid #434f5e;color:#e5e9f0;font-size:11px;padding:2px 5px;border-radius:3px;height:24px}
.ms3-lib-strip{display:flex;gap:0;overflow-x:auto;background:#d1d5db;border-bottom:2px solid #4b5563;flex-shrink:0;min-height:142px;max-height:170px}
.ms3-lib-empty{padding:18px;color:#334155;font-weight:600;display:flex;align-items:center;gap:10px}
.ms3-pcard{flex:0 0 118px;display:flex;flex-direction:column;background:#f8fafc;border-right:1px solid #9ca3af;color:#0f172a;cursor:pointer;overflow:hidden}
.ms3-pcard.sel{outline:2px solid #0284c7;outline-offset:-2px;background:#eff6ff}
.ms3-pcard-thumb{height:48px;display:flex;align-items:center;justify-content:center;padding:3px;background:#fff;border-bottom:1px solid #cbd5e1}
.ms3-pcard-thumb svg{max-width:100%;max-height:100%}
.ms3-pcard-title{font-size:9.5px;font-weight:700;padding:2px 4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;background:#f1f5f9;border-bottom:1px solid #cbd5e1;display:flex;justify-content:space-between;gap:2px}
.ms3-pcard-cat{font-size:8.5px;color:#475569;font-weight:600}
.ms3-pcard-sizes{flex:1;overflow-y:auto;font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:9.5px}
.ms3-sz-row{display:flex;justify-content:space-between;padding:1px 4px;border-bottom:1px solid #e2e8f0;line-height:1.28}
.ms3-sz-row.active{background:#0284c7;color:#fff;font-weight:700}
.ms3-sz-row.pending{color:#b45309}
.ms3-sz-row.done{color:#15803d}
.ms3-sz-row.active.pending,.ms3-sz-row.active.done{color:#fff}
.ms3-main{display:flex;flex:1;min-height:0;overflow:hidden}
.ms3-side{width:255px;flex-shrink:0;background:#1a2027;border-right:1px solid #374151;display:flex;flex-direction:column;min-height:0}
.ms3-side.right{border-right:0;border-left:1px solid #374151;width:270px}
.ms3-side.collapsed{display:none}
.ms3-tabs{display:flex;background:#15191e;border-bottom:1px solid #334155;flex-shrink:0}
.ms3-tabs button{flex:1;background:transparent;border:0;border-bottom:2px solid transparent;color:#94a3b8;font-size:10.5px;font-weight:600;padding:6px 3px;cursor:pointer;white-space:nowrap}
.ms3-tabs button.on{color:#38bdf8;border-bottom-color:#38bdf8;background:#1e2630}
.ms3-panel-body{flex:1;overflow-y:auto;padding:8px 9px;display:flex;flex-direction:column;gap:8px;user-select:text}
.ms3-canvas-wrap{flex:1;min-width:0;position:relative;background:#4b5563;overflow:hidden;display:flex;flex-direction:column}
.ms3-canvas-stage{flex:1;position:relative;overflow:hidden;cursor:default;touch-action:none}
.ms3-canvas-stage.panning{cursor:grabbing}
.ms3-canvas-inner{position:absolute;inset:0;transform-origin:0 0}
.ms3-canvas-badge{position:absolute;top:6px;left:8px;z-index:10;background:rgba(15,23,42,.82);color:#e2e8f0;font-size:10.5px;padding:3px 8px;border-radius:4px;border:1px solid #475569;pointer-events:none}
.ms3-toast{position:absolute;bottom:10px;right:10px;z-index:20;background:#0f172a;color:#e0f2fe;border:1px solid #0284c7;padding:6px 10px;border-radius:4px;font-size:11px;max-width:340px;box-shadow:0 4px 16px rgba(0,0,0,.4)}
.ms3-toast.err{border-color:#dc2626;color:#fecaca;background:#450a0a}
.ms3-field{display:flex;flex-direction:column;gap:2px}
.ms3-field label{font-size:10px;color:#94a3b8;font-weight:600}
.ms3-field input,.ms3-field select,.ms3-field textarea{background:#0f172a;border:1px solid #334155;color:#f1f5f9;font-size:11.5px;padding:4px 6px;border-radius:3px}
.ms3-row2{display:grid;grid-template-columns:1fr 1fr;gap:6px}
.ms3-box{background:#141920;border:1px solid #2e3640;border-radius:4px;padding:7px}
.ms3-box h4{margin:0 0 5px;font-size:10.5px;color:#7dd3fc;text-transform:uppercase;letter-spacing:.04em}
.ms3-kpi-grid{display:grid;grid-template-columns:1fr 1fr;gap:5px}
.ms3-kpi{background:#0f172a;border:1px solid #2e3640;border-radius:3px;padding:5px 7px}
.ms3-kpi small{display:block;font-size:9.5px;color:#94a3b8}
.ms3-kpi strong{font-size:13px;color:#f8fafc;font-family:ui-monospace,Consolas,monospace}
.ms3-tbl{width:100%;border-collapse:collapse;font-size:10.5px}
.ms3-tbl th,.ms3-tbl td{border-bottom:1px solid #2e3640;padding:3px 4px;text-align:left}
.ms3-tbl th{color:#94a3b8;font-weight:600}
.ms3-tbl input{width:46px;background:#0f172a;border:1px solid #334155;color:#f8fafc;font-size:10.5px;padding:2px 4px;border-radius:2px}
.ms3-pill{display:inline-block;padding:1px 5px;border-radius:3px;font-size:9.5px;font-weight:700}
.ms3-pill.ok{background:#14532d;color:#86efac}
.ms3-pill.warn{background:#78350f;color:#fde68a}
.ms3-pill.err{background:#7f1d1d;color:#fca5a5}
.ms3-bar-track{height:7px;background:#0f172a;border-radius:2px;overflow:hidden;border:1px solid #334155}
.ms3-bar-fill{height:100%;background:linear-gradient(90deg,#0284c7,#22c55e)}
.ms3-status{display:flex;flex-wrap:wrap;align-items:center;gap:12px;background:#11151a;border-top:1px solid #374151;padding:4px 10px;font-size:11px;font-family:ui-monospace,SFMono-Regular,Consolas,monospace;color:#cbd5e1;flex-shrink:0}
.ms3-status b{color:#f8fafc;font-weight:700}
.ms3-status .eff{color:#4ade80}
.ms3-status .warn-txt{color:#fbbf24}
.ms3-status .spacer{flex:1}
@media(max-width:960px){.ms3-side,.ms3-side.right{width:210px}}
@media(max-width:720px){.ms3-main{flex-direction:column}.ms3-side,.ms3-side.right{width:100%;max-height:220px;border-right:0;border-left:0;border-bottom:1px solid #374151}}
`;
  document.head.appendChild(st);
}

function makeThumbSvg(piece, color = '#0000e6') {
  const poly = piece?.poly || [];
  if (poly.length < 3) return '';
  const b = ME.polygonBounds(poly);
  const pad = Math.max(b.w, b.h) * 0.08 + 0.5;
  const vb = `${(b.minX - pad).toFixed(1)} ${(b.minY - pad).toFixed(1)} ${(b.w + pad * 2).toFixed(1)} ${(b.h + pad * 2).toFixed(1)}`;
  const pts = poly.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  return `<svg viewBox="${vb}" preserveAspectRatio="xMidYMid meet"><polygon points="${pts}" fill="${color}" stroke="#0f172a" stroke-width="${Math.max(0.4, Math.max(b.w, b.h) * 0.025).toFixed(2)}"/></svg>`;
}

export function mountMarkerStudio3000(container, host = {}) {
  injectStyles();

  let project = loadProjectFromStorage() || ME.createDefaultMarkerProject();
  const history = ME.createHistoryStack(50);

  // Initial auto-sync from host CAD pieces only if project has zero patterns
  const syncFromHostCad = (silent = false) => {
    const cadStats = typeof host.getCadPieceStats === 'function' ? host.getCadPieceStats() : [];
    if (!cadStats.length) {
      if (!silent) notify('No 2D CAD pieces found in active design. Import DXF/SVG or create pieces in CAD.', true);
      return;
    }
    pushUndo();
    const mapped = cadStats.map((st, idx) => ME.buildMarkerPieceFromCadStat(st, idx));
    project.patterns = mapped;
    project.placements = ME.expandPlacementsFromRequirements(project, []);
    const res = ME.runAutoNesting(project, { runs: 3 });
    project.placements = res.placements;
    if (project.autoLength) project.markerLengthCm = res.markerLengthCm;
    project.nestingHistory = [{
      at: new Date().toISOString().slice(0, 19).replace('T', ' '),
      strategy: res.strategy,
      placed: res.placedCount,
      unplaced: res.unplaced.length,
      lengthCm: res.markerLengthCm,
      efficiencyPct: res.efficiencyPct,
      elapsedMs: res.elapsedMs
    }, ...(project.nestingHistory || [])].slice(0, 15);
    saveProjectToStorage(project);
    if (typeof host.onPatternsChange === 'function') host.onPatternsChange(project.patterns);
    if (!silent) notify(`Synced ${mapped.length} piece(s) from CAD and nested (${res.efficiencyPct}% efficiency).`);
    render();
  };

  if (!project.patterns.length) {
    const cadStats = typeof host.getCadPieceStats === 'function' ? host.getCadPieceStats() : [];
    if (cadStats.length) {
      project.patterns = cadStats.map((st, idx) => ME.buildMarkerPieceFromCadStat(st, idx));
      project.placements = ME.expandPlacementsFromRequirements(project, []);
      const res = ME.runAutoNesting(project, { runs: 2 });
      project.placements = res.placements;
      if (project.autoLength) project.markerLengthCm = res.markerLengthCm;
      saveProjectToStorage(project);
    }
  }
  if (typeof host.onPatternsChange === 'function' && project.patterns.length) {
    host.onPatternsChange(project.patterns);
  }

  const ui = {
    openMenu: null,
    leftTab: 'sizes', // sizes | fabric | bundles | patterns
    rightTab: 'props', // props | analytics | cutting | ai
    leftOpen: true,
    rightOpen: true,
    fullscreen: false,
    showGrid: true,
    showRulers: true,
    panMode: false,
    zoom: 1,
    panX: 0,
    panY: 0,
    selectedIds: [],
    selectedPatternId: '',
    sizeFilter: '',
    cursorX: 0,
    cursorY: 0,
    toast: '',
    toastErr: false,
    toastTimer: null,
    lastNestSummary: null,
    aiText: '',
    aiBusy: false
  };

  let drag = null;

  function pushUndo() {
    ME.pushHistory(history, {
      patterns: project.patterns,
      placements: project.placements,
      sizeRatios: project.sizeRatios,
      fabric: project.fabric,
      gapCm: project.gapCm,
      markerLengthCm: project.markerLengthCm,
      autoLength: project.autoLength
    });
  }

  function applySnapshot(snap) {
    if (!snap) return;
    project.patterns = snap.patterns;
    project.placements = snap.placements;
    project.sizeRatios = snap.sizeRatios;
    project.fabric = snap.fabric;
    project.gapCm = snap.gapCm;
    project.markerLengthCm = snap.markerLengthCm;
    project.autoLength = snap.autoLength;
    saveProjectToStorage(project);
    render();
  }

  function notify(msg, isErr = false) {
    ui.toast = msg;
    ui.toastErr = isErr;
    clearTimeout(ui.toastTimer);
    ui.toastTimer = setTimeout(() => {
      ui.toast = '';
      const el = container.querySelector('.ms3-toast');
      if (el) el.remove();
    }, 4200);
    renderToastOnly();
  }

  function renderToastOnly() {
    const wrap = container.querySelector('.ms3-canvas-wrap');
    if (!wrap) return;
    const old = wrap.querySelector('.ms3-toast');
    if (old) old.remove();
    if (ui.toast) {
      const div = document.createElement('div');
      div.className = 'ms3-toast' + (ui.toastErr ? ' err' : '');
      div.textContent = ui.toast;
      wrap.appendChild(div);
    }
  }

  function downloadFile(content, filename, mime) {
    if (typeof host.download === 'function') {
      host.download(content, filename, mime);
      return;
    }
    const blob = content instanceof Uint8Array ? new Blob([content], { type: mime }) : new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function guardExport(kind, filename, sizeFn, execFn) {
    if (typeof host.guardSaveExport === 'function') {
      host.guardSaveExport(kind, filename, sizeFn, execFn);
    } else {
      notify('Payment confirmation via DANA is required before exporting files.', true);
    }
  }

  function computeDerived() {
    const lenArg = project.autoLength ? 0 : project.markerLengthCm;
    const analytics = ME.analyzeMarkerEfficiency(project, project.placements, lenArg);
    const bundles = ME.generateBundles(project, project.placements);
    const validation = ME.validateCuttingPrep(project, project.placements, lenArg);
    const req = ME.calculatePieceRequirements(project);
    return { analytics, bundles, validation, req };
  }

  function runNest(runs = 4) {
    if (!project.patterns.length) {
      notify('Add or sync pattern pieces before running auto-nest.', true);
      return;
    }
    pushUndo();
    const res = ME.runAutoNesting(project, { runs });
    project.placements = res.placements;
    if (project.autoLength) project.markerLengthCm = res.markerLengthCm;
    ui.lastNestSummary = res;
    project.nestingHistory = [{
      at: new Date().toISOString().slice(0, 19).replace('T', ' '),
      strategy: res.strategy,
      placed: res.placedCount,
      unplaced: res.unplaced.length,
      lengthCm: res.markerLengthCm,
      efficiencyPct: res.efficiencyPct,
      elapsedMs: res.elapsedMs
    }, ...(project.nestingHistory || [])].slice(0, 15);
    saveProjectToStorage(project);
    notify(`Auto-Nest (${res.strategy}): ${res.placedCount} placed, ${res.unplaced.length} unplaced, ${res.efficiencyPct}% efficiency (${res.elapsedMs}ms).`);
    render();
  }

  function runCompact() {
    if (!project.placements.some(p => p.placed)) return;
    pushUndo();
    project.placements = ME.compactPlacements(project, project.placements);
    if (project.autoLength) {
      const a = ME.analyzeMarkerEfficiency(project, project.placements, 0);
      project.markerLengthCm = a.markerLengthCm;
    }
    saveProjectToStorage(project);
    notify('Compacted unlocked pattern pieces.');
    render();
  }

  function rotateSelected(deltaDeg) {
    const sel = project.placements.filter(p => ui.selectedIds.includes(p.id) && p.placed && !p.locked);
    if (!sel.length) return;
    pushUndo();
    const patMap = new Map(project.patterns.map(p => [p.id, p]));
    for (const pl of sel) {
      const pat = patMap.get(pl.patternId);
      const allowed = pat ? ME.getAllowedAnglesForPiece(pat, project.fabric, project.allowCrossGrain) : [0, 90, 180, 270];
      const next = (((Number(pl.rot) || 0) + deltaDeg) % 360 + 360) % 360;
      if (allowed.includes(next)) {
        pl.rot = next;
      } else {
        // Jump to next allowed angle if rotation step violates grainline
        const idx = allowed.indexOf(pl.rot || 0);
        pl.rot = allowed[(idx + 1) % allowed.length];
        notify(`Grainline rule restricts ${pat?.name || 'piece'} to ${allowed.join('° / ')}°.`);
      }
    }
    saveProjectToStorage(project);
    render();
  }

  function mirrorSelected() {
    const sel = project.placements.filter(p => ui.selectedIds.includes(p.id) && !p.locked);
    if (!sel.length) return;
    const patMap = new Map(project.patterns.map(p => [p.id, p]));
    pushUndo();
    let changed = 0;
    for (const pl of sel) {
      const pat = patMap.get(pl.patternId);
      if (pat && pat.allowMirror === false) continue;
      pl.mirrorX = !pl.mirrorX;
      changed++;
    }
    saveProjectToStorage(project);
    if (!changed) notify('Selected piece(s) do not permit mirroring.', true);
    render();
  }

  function toggleLockSelected() {
    const sel = project.placements.filter(p => ui.selectedIds.includes(p.id));
    if (!sel.length) return;
    pushUndo();
    const target = !sel.every(p => p.locked);
    for (const pl of sel) pl.locked = target;
    saveProjectToStorage(project);
    render();
  }

  function toggleHideSelected() {
    const sel = project.placements.filter(p => ui.selectedIds.includes(p.id));
    if (!sel.length) return;
    pushUndo();
    for (const pl of sel) pl.hidden = !pl.hidden;
    saveProjectToStorage(project);
    render();
  }

  function duplicateSelected() {
    const sel = project.placements.filter(p => ui.selectedIds.includes(p.id));
    if (!sel.length) return;
    pushUndo();
    const newIds = [];
    for (const pl of sel) {
      const copy = {
        ...pl,
        id: `pl_dup_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        x: ME.roundNum(pl.x + 4, 2),
        y: ME.roundNum(pl.y + 4, 2),
        locked: false
      };
      project.placements.push(copy);
      newIds.push(copy.id);
    }
    ui.selectedIds = newIds;
    saveProjectToStorage(project);
    render();
  }

  function unplaceSelected() {
    const sel = project.placements.filter(p => ui.selectedIds.includes(p.id) && !p.locked);
    if (!sel.length) return;
    pushUndo();
    for (const pl of sel) pl.placed = false;
    saveProjectToStorage(project);
    render();
  }

  function handleImportFile(file) {
    if (!file) return;
    if (file.size > MAX_IMPORT_BYTES) {
      notify('File too large (max 10 MB).', true);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      const name = String(file.name || '').toLowerCase();
      try {
        if (name.endsWith('.json')) {
          const parsed = safeJsonParse(text);
          if (!parsed || !Array.isArray(parsed.patterns)) throw new Error('Invalid Marker Studio project JSON.');
          pushUndo();
          project = ME.createDefaultMarkerProject(parsed);
          saveProjectToStorage(project);
          if (typeof host.onPatternsChange === 'function') host.onPatternsChange(project.patterns);
          notify(`Loaded project "${project.name}" (${project.patterns.length} patterns).`);
          render();
          return;
        }
        let imported = [];
        if (name.endsWith('.svg')) {
          imported = ME.parseSVGPatterns(text, { scale: 1 });
        } else if (name.endsWith('.dxf')) {
          imported = ME.parseDXFPatterns(text, { unit: 'mm', flipY: true });
        } else {
          throw new Error('Supported files: .dxf, .svg, or .json project.');
        }
        if (!imported.length) {
          notify('No valid closed pattern polygons found in file.', true);
          return;
        }
        pushUndo();
        project.patterns = [...project.patterns, ...imported];
        project.placements = ME.expandPlacementsFromRequirements(project, project.placements);
        saveProjectToStorage(project);
        if (typeof host.onPatternsChange === 'function') host.onPatternsChange(project.patterns);
        notify(`Imported ${imported.length} pattern piece(s) from ${file.name}.`);
        render();
      } catch (err) {
        notify(String(err?.message || err), true);
      }
    };
    reader.readAsText(file);
  }

  function doExport(kind) {
    const { analytics, bundles, validation } = computeDerived();
    const safeName = (project.orderCode || project.name || 'marker').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    if (kind === 'json') {
      const body = JSON.stringify(project, null, 2);
      guardExport('json', `${safeName}.marker.json`, () => body.length, () => {
        downloadFile(body, `${safeName}.marker.json`, 'application/json');
        notify('Marker project saved as JSON.');
      });
    } else if (kind === 'dxf') {
      const dxf = ME.exportMarkerDXF(project, project.placements, project.autoLength ? 0 : project.markerLengthCm);
      guardExport('dxf', `${safeName}-marker.dxf`, () => dxf.length, () => {
        downloadFile(dxf, `${safeName}-marker.dxf`, 'application/dxf');
        notify('Exported layered DXF marker (CUT, GRAIN, NOTCH, TEXT, MARKER_BORDER).');
      });
    } else if (kind === 'svg') {
      const svg = ME.exportMarkerSVG(project, project.placements, project.autoLength ? 0 : project.markerLengthCm, {
        showGrid: ui.showGrid,
        showRulers: ui.showRulers
      });
      guardExport('svg', `${safeName}-marker.svg`, () => svg.length, () => {
        downloadFile(svg, `${safeName}-marker.svg`, 'image/svg+xml');
        notify('Exported SVG marker layout.');
      });
    } else if (kind === 'pdf') {
      const pdf = ME.exportMarkerPDF(project, project.placements, analytics, bundles, validation);
      guardExport('techpack', `${safeName}-marker.pdf`, () => pdf.length, () => {
        downloadFile(pdf, `${safeName}-marker.pdf`, 'application/pdf');
        notify('Exported PDF marker layout & report.');
      });
    } else if (kind === 'csv') {
      const csv = ME.exportProductionCSV(project, project.placements, analytics, bundles);
      guardExport('csv', `${safeName}-production.csv`, () => csv.length, () => {
        downloadFile(csv, `${safeName}-production.csv`, 'text/csv');
        notify('Exported CSV production report.');
      });
    } else if (kind === 'xlsx') {
      const xlsx = ME.exportMaterialXLSX(project, project.placements, analytics, bundles);
      guardExport('xlsx', `${safeName}-material.xlsx`, () => xlsx.byteLength, () => {
        downloadFile(xlsx, `${safeName}-material.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        notify('Exported XLSX material & bundle workbook.');
      });
    }
  }

  async function askAiAssistant(customPrompt = '') {
    const { analytics, bundles, validation } = computeDerived();
    const det = ME.analyzeMarkerDeterministic(project, project.placements, analytics, bundles, validation);
    ui.aiBusy = true;
    ui.aiText = det.summary;
    render();
    try {
      const prompt = customPrompt || `Analyze this garment marker layout: fabric ${project.fabric.name} width ${analytics.effectiveWidthCm}cm, length ${analytics.markerLengthCm}cm, efficiency ${analytics.efficiencyPct}%, waste ${analytics.wastePct}%, placed ${analytics.placedPieces}/${analytics.totalPieces} pieces, overlaps ${validation.violations.overlapPairs.length}, boundary issues ${validation.violations.boundaryIssues.length}. Suggest practical nesting improvements.`;
      const res = await fetch('/api/ai/design-assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, mode: 'analysis', language: host.lang || 'en' })
      });
      if (res.ok) {
        const data = await res.json();
        const text = data?.reply || data?.text || data?.analysis || '';
        if (text) ui.aiText = String(text);
      }
    } catch {
      // Fall back cleanly to deterministic analysis
    } finally {
      ui.aiBusy = false;
      render();
    }
  }

  function renderMenus() {
    const menus = [
      {
        id: 'file', label: 'File', items: [
          { act: 'syncCad', label: 'Sync from 2D CAD' },
          { act: 'sendToFit', label: 'Send to Virtual Fitting 3000' },
          { act: 'importFile', label: 'Import DXF / SVG / JSON…' },
          { sep: true },
          { act: 'exp:json', label: 'Save Project (.json)' },
          { act: 'newProj', label: 'Reset Blank Project' }
        ]
      },
      {
        id: 'piece', label: 'Piece', items: [
          { act: 'rot90', label: 'Rotate +90°', kbd: 'R' },
          { act: 'rot180', label: 'Rotate 180°' },
          { act: 'mirror', label: 'Mirror Selected' },
          { act: 'dup', label: 'Duplicate Piece' },
          { sep: true },
          { act: 'lock', label: 'Lock / Unlock' },
          { act: 'hide', label: 'Show / Hide' },
          { act: 'unplace', label: 'Unplace Selected', kbd: 'Del' }
        ]
      },
      {
        id: 'marker', label: 'Marker', items: [
          { act: 'tab:sizes', label: 'Size Ratios & Order' },
          { act: 'tab:fabric', label: 'Fabric Configuration' },
          { act: 'tab:patterns', label: 'Pattern Library Metadata' }
        ]
      },
      {
        id: 'grouping', label: 'Grouping', items: [
          { act: 'tab:bundles', label: 'Bundle Management' },
          { act: 'clearFilter', label: 'Clear Size Filter' }
        ]
      },
      {
        id: 'nesting', label: 'Nesting', items: [
          { act: 'nest:4', label: 'Auto-Nest (4 Runs)' },
          { act: 'nest:8', label: 'Deep Auto-Nest (8 Runs)' },
          { act: 'compact', label: 'Compact Layout' },
          { sep: true },
          { act: 'undo', label: 'Undo', kbd: 'Ctrl+Z' },
          { act: 'redo', label: 'Redo', kbd: 'Ctrl+Y' }
        ]
      },
      {
        id: 'view', label: 'View', items: [
          { act: 'zoomFit', label: 'Fit Marker to View' },
          { act: 'toggleGrid', label: ui.showGrid ? 'Hide Grid' : 'Show Grid' },
          { act: 'toggleRulers', label: ui.showRulers ? 'Hide Rulers' : 'Show Rulers' },
          { act: 'toggleLeft', label: ui.leftOpen ? 'Hide Left Panel' : 'Show Left Panel' },
          { act: 'toggleRight', label: ui.rightOpen ? 'Hide Inspector' : 'Show Inspector' },
          { act: 'toggleFull', label: ui.fullscreen ? 'Exit Fullscreen' : 'Fullscreen Workspace' }
        ]
      },
      {
        id: 'options', label: 'Options', items: [
          { act: 'unit:mm', label: 'Units: Millimeters (mm)' },
          { act: 'unit:cm', label: 'Units: Centimeters (cm)' },
          { act: 'unit:in', label: 'Units: Inches (in)' }
        ]
      },
      {
        id: 'export', label: 'Export', items: [
          { act: 'exp:dxf', label: 'Export DXF (Layered)' },
          { act: 'exp:svg', label: 'Export SVG Layout' },
          { act: 'exp:pdf', label: 'Export PDF Report' },
          { act: 'exp:csv', label: 'Export CSV Production' },
          { act: 'exp:xlsx', label: 'Export XLSX Workbook' }
        ]
      }
    ];

    return menus.map(m => `
      <div class="ms3-menu-wrap">
        <button type="button" class="ms3-menu-btn ${ui.openMenu === m.id ? 'open' : ''}" data-ms-menu="${m.id}">${esc(m.label)}</button>
        ${ui.openMenu === m.id ? `<div class="ms3-menu-dd">${m.items.map(it =>
          it.sep
            ? '<div class="ms3-menu-sep"></div>'
            : `<button type="button" data-ms-act="${esc(it.act)}"><span>${esc(it.label)}</span>${it.kbd ? `<span style="opacity:.6;font-size:10px">${esc(it.kbd)}</span>` : ''}</button>`
        ).join('')}</div>` : ''}
      </div>
    `).join('');
  }

  function renderPieceStrip(req) {
    if (!project.patterns.length) {
      return `<div class="ms3-lib-empty">No patterns loaded yet. <button type="button" class="ms3-btn primary" data-ms-act="syncCad">Sync from 2D CAD</button> <button type="button" class="ms3-btn" data-ms-act="importFile">Import DXF / SVG</button></div>`;
    }
    return project.patterns.map((pat, pIdx) => {
      const sizeRows = project.sizes.map(sz => {
        const exp = req.byPattern[pat.id]?.bySize?.[sz] || 0;
        const placed = project.placements.filter(pl => pl.patternId === pat.id && pl.size === sz && pl.placed && !pl.hidden).length;
        const active = ui.sizeFilter === sz;
        const cls = active ? 'active' : (exp > 0 && placed === exp ? 'done' : (exp > placed ? 'pending' : ''));
        return `<div class="ms3-sz-row ${cls}" data-ms-pfilter="${esc(pat.id)}::${esc(sz)}"><span>${esc(sz)}</span><span>${placed}/${exp}</span></div>`;
      }).join('');
      const isSel = ui.selectedPatternId === pat.id;
      return `<div class="ms3-pcard ${isSel ? 'sel' : ''}" data-ms-patcard="${esc(pat.id)}">
        <div class="ms3-pcard-thumb">${makeThumbSvg(pat, '#0000e6')}</div>
        <div class="ms3-pcard-title" title="${esc(pat.name)}"><span>${esc(pat.name.slice(0, 12))}</span><span class="ms3-pcard-cat">${esc(pat.category.slice(0, 4))}</span></div>
        <div class="ms3-pcard-sizes">${sizeRows}</div>
      </div>`;
    }).join('');
  }

  function renderLeftPanel(derived) {
    const { bundles, req } = derived;
    if (ui.leftTab === 'sizes') {
      return `
        <div class="ms3-box">
          <h4>Size Ratios (${req.totalGarments} Garments)</h4>
          <table class="ms3-tbl">
            <thead><tr><th>Size</th><th>Qty</th><th>Pieces</th><th></th></tr></thead>
            <tbody>
              ${project.sizes.map((sz, i) => `
                <tr>
                  <td><span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${ME.getSizeColor(sz, i)};margin-right:4px"></span><b>${esc(sz)}</b></td>
                  <td><input type="number" min="0" max="500" step="1" data-ms-ratio="${esc(sz)}" value="${Math.max(0, Number(project.sizeRatios[sz]) || 0)}"></td>
                  <td>${req.bySize[sz] || 0}</td>
                  <td>${project.sizes.length > 1 ? `<button type="button" class="ms3-btn" style="height:18px;padding:0 4px" data-ms-delsize="${esc(sz)}">×</button>` : ''}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
          <div style="display:flex;gap:4px;margin-top:6px">
            <input id="ms3NewSize" placeholder="Custom (e.g. 3XL)" style="flex:1;background:#0f172a;border:1px solid #334155;color:#f1f5f9;font-size:11px;padding:3px 5px;border-radius:3px">
            <button type="button" class="ms3-btn" data-ms-act="addSize">+ Size</button>
          </div>
        </div>
        <div class="ms3-box">
          <h4>Production Order</h4>
          <div class="ms3-field"><label>Project Name</label><input data-ms-proj="name" value="${esc(project.name)}"></div>
          <div class="ms3-field" style="margin-top:5px"><label>Order Code</label><input data-ms-proj="orderCode" value="${esc(project.orderCode)}"></div>
          <div class="ms3-field" style="margin-top:5px"><label>Min Cutting Gap (cm)</label><input type="number" min="0" max="10" step="0.1" data-ms-proj="gapCm" value="${project.gapCm}"></div>
          <button type="button" class="ms3-btn primary" style="width:100%;margin-top:7px;justify-content:center" data-ms-act="applyRatios">Apply Ratios &amp; Rebuild</button>
        </div>
      `;
    }

    if (ui.leftTab === 'fabric') {
      const f = project.fabric;
      return `
        <div class="ms3-box">
          <h4>Fabric Specification</h4>
          <div class="ms3-field"><label>Fabric Name</label><input data-ms-fab="name" value="${esc(f.name)}"></div>
          <div class="ms3-row2" style="margin-top:5px">
            <div class="ms3-field"><label>Code</label><input data-ms-fab="code" value="${esc(f.code)}"></div>
            <div class="ms3-field"><label>Type</label><select data-ms-fab="type">${ME.FABRIC_TYPES.map(t => `<option value="${esc(t)}" ${f.type === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></div>
          </div>
          <div class="ms3-row2" style="margin-top:5px">
            <div class="ms3-field"><label>Full Width (cm)</label><input type="number" min="20" max="400" step="0.5" data-ms-fab="widthCm" value="${f.widthCm}"></div>
            <div class="ms3-field"><label>Effective Width (cm)</label><input type="number" min="15" max="400" step="0.5" data-ms-fab="effectiveWidthCm" value="${f.effectiveWidthCm}"></div>
          </div>
          <div class="ms3-row2" style="margin-top:5px">
            <div class="ms3-field"><label>Thickness (mm)</label><input type="number" min="0.05" max="20" step="0.05" data-ms-fab="thicknessMm" value="${f.thicknessMm}"></div>
            <div class="ms3-field"><label>Inventory (m)</label><input type="number" min="0" step="1" data-ms-fab="inventoryMeters" value="${f.inventoryMeters}"></div>
          </div>
          <div class="ms3-row2" style="margin-top:5px">
            <div class="ms3-field"><label>Fabric Mode</label><select data-ms-fab="fabricMode">
              ${['two-way', 'one-way', 'stripe', 'plaid'].map(m => `<option value="${m}" ${f.fabricMode === m ? 'selected' : ''}>${m}</option>`).join('')}
            </select></div>
            <div class="ms3-field"><label>Nap Direction</label><select data-ms-fab="napDirection">
              ${['none', 'one-way', 'two-way'].map(m => `<option value="${m}" ${f.napDirection === m ? 'selected' : ''}>${m}</option>`).join('')}
            </select></div>
          </div>
          <div class="ms3-row2" style="margin-top:5px">
            <div class="ms3-field"><label>Stripe Repeat (cm)</label><input type="number" min="0" step="0.5" data-ms-fab="stripeRepeatCm" value="${f.stripeRepeatCm || 0}"></div>
            <div class="ms3-field"><label>Plaid Repeat (cm)</label><input type="number" min="0" step="0.5" data-ms-fab="plaidRepeatCm" value="${f.plaidRepeatCm || 0}"></div>
          </div>
          <div class="ms3-field" style="margin-top:5px"><label>Price per Meter (optional)</label><input type="number" min="0" step="0.1" data-ms-fab="pricePerMeter" value="${f.pricePerMeter || 0}"></div>
          <label style="display:flex;align-items:center;gap:6px;margin-top:7px;font-size:11px"><input type="checkbox" data-ms-proj-chk="allowCrossGrain" ${project.allowCrossGrain ? 'checked' : ''}> Allow 90°/270° cross-grain rotation</label>
          <div class="ms3-row2" style="margin-top:7px">
            <label style="display:flex;align-items:center;gap:5px;font-size:11px"><input type="checkbox" data-ms-proj-chk="autoLength" ${project.autoLength ? 'checked' : ''}> Auto Length</label>
            <div class="ms3-field"><label>Manual Len (cm)</label><input type="number" min="20" max="5000" step="1" data-ms-proj="markerLengthCm" value="${ME.roundNum(project.markerLengthCm, 1)}" ${project.autoLength ? 'disabled' : ''}></div>
          </div>
        </div>
      `;
    }

    if (ui.leftTab === 'bundles') {
      return `
        <div class="ms3-box">
          <h4>Bundles (${bundles.placedBundles}/${bundles.totalBundles} Complete)</h4>
          ${bundles.hasDuplicates ? `<div class="ms3-pill err" style="margin-bottom:5px">${bundles.duplicates.length} duplicate(s) detected</div>` : ''}
          <table class="ms3-tbl">
            <thead><tr><th>#</th><th>Size</th><th>Qty</th><th>Pcs</th><th>Status</th></tr></thead>
            <tbody>
              ${bundles.bundles.map(b => `
                <tr>
                  <td>${b.bundleNo}</td>
                  <td><b>${esc(b.size)}</b></td>
                  <td>${b.orderQty}</td>
                  <td>${b.placedPieces}/${b.expectedPieces}</td>
                  <td><span class="ms3-pill ${b.status === 'complete' ? 'ok' : (b.status === 'partial' ? 'warn' : 'err')}">${esc(b.status)}</span></td>
                </tr>
              `).join('') || '<tr><td colspan="5" style="color:#94a3b8">No bundles yet.</td></tr>'}
            </tbody>
          </table>
        </div>
      `;
    }

    // patterns tab
    return `
      <div class="ms3-box">
        <h4>Pattern Pieces (${project.patterns.length})</h4>
        <div style="display:flex;gap:4px;margin-bottom:6px">
          <button type="button" class="ms3-btn primary" style="flex:1;justify-content:center" data-ms-act="syncCad">Sync CAD</button>
          <button type="button" class="ms3-btn" style="flex:1;justify-content:center" data-ms-act="importFile">Import File</button>
        </div>
        ${project.patterns.map(p => `
          <div style="border:1px solid #2e3640;border-radius:3px;padding:5px;margin-bottom:5px;background:#0f172a">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:4px">
              <input data-ms-pat="${esc(p.id)}:name" value="${esc(p.name)}" style="flex:1;min-width:0;background:#1e293b;border:1px solid #334155;color:#fff;font-size:11px;padding:2px 4px">
              <button type="button" class="ms3-btn warn" style="height:20px;padding:0 5px" data-ms-delpat="${esc(p.id)}">×</button>
            </div>
            <div class="ms3-row2" style="margin-top:4px">
              <select data-ms-pat="${esc(p.id)}:category" style="background:#1e293b;border:1px solid #334155;color:#e2e8f0;font-size:10px;padding:2px">
                ${ME.COMPONENT_TYPES.map(c => `<option value="${c}" ${p.category === c ? 'selected' : ''}>${c}</option>`).join('')}
              </select>
              <input type="number" min="1" max="20" data-ms-pat="${esc(p.id)}:qtyPerGarment" value="${p.qtyPerGarment || 1}" title="Qty per garment" style="background:#1e293b;border:1px solid #334155;color:#e2e8f0;font-size:10px;padding:2px 4px">
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:7px;margin-top:4px;font-size:10px;color:#cbd5e1">
              <label><input type="checkbox" data-ms-patchk="${esc(p.id)}:pair" ${p.pair ? 'checked' : ''}> Pair</label>
              <label><input type="checkbox" data-ms-patchk="${esc(p.id)}:grainLocked" ${p.grainLocked !== false ? 'checked' : ''}> Grain</label>
              <label><input type="checkbox" data-ms-patchk="${esc(p.id)}:allowMirror" ${p.allowMirror !== false ? 'checked' : ''}> Mirror</label>
              <span style="margin-left:auto;color:#94a3b8">${p.areaCm2} cm²</span>
            </div>
          </div>
        `).join('') || '<div style="color:#94a3b8;font-size:11px">Empty library.</div>'}
      </div>
    `;
  }

  function renderRightPanel(derived) {
    const { analytics, bundles, validation } = derived;
    const patMap = new Map(project.patterns.map(p => [p.id, p]));

    if (ui.rightTab === 'props') {
      const selPl = ui.selectedIds.length === 1
        ? project.placements.find(p => p.id === ui.selectedIds[0])
        : null;
      if (!selPl) {
        return `<div class="ms3-box"><h4>Selection Inspector</h4><div style="color:#94a3b8;font-size:11px">${ui.selectedIds.length > 1 ? `${ui.selectedIds.length} pieces selected. Use toolbar to rotate, mirror, lock, or duplicate.` : 'Click any piece on the marker canvas to inspect or edit coordinates, rotation, mirroring, and lock status.'}</div></div>
        <div class="ms3-box"><h4>Quick Nest Summary</h4>
          <div class="ms3-kpi-grid">
            <div class="ms3-kpi"><small>Efficiency</small><strong style="color:#4ade80">${analytics.efficiencyPct}%</strong></div>
            <div class="ms3-kpi"><small>Waste</small><strong>${analytics.wastePct}%</strong></div>
            <div class="ms3-kpi"><small>Length</small><strong>${esc(ME.formatLength(analytics.markerLengthCm, project.unit))}</strong></div>
            <div class="ms3-kpi"><small>Yield / Pc</small><strong style="font-size:11px">${esc(analytics.avgConsumptionYieldText)}</strong></div>
          </div>
        </div>`;
      }
      const pat = patMap.get(selPl.patternId);
      const geom = pat ? ME.getOrientedGeometry(pat, selPl) : null;
      return `
        <div class="ms3-box">
          <h4>${esc(pat?.name || 'Piece')} [${esc(selPl.size)}${selPl.side ? ' ' + esc(selPl.side) : ''}]</h4>
          <div class="ms3-row2">
            <div class="ms3-field"><label>X (cm)</label><input type="number" step="0.5" data-ms-pl="x" value="${selPl.x}"></div>
            <div class="ms3-field"><label>Y (cm)</label><input type="number" step="0.5" data-ms-pl="y" value="${selPl.y}"></div>
          </div>
          <div class="ms3-row2" style="margin-top:5px">
            <div class="ms3-field"><label>Rotation (°)</label><input type="number" step="90" data-ms-pl="rot" value="${selPl.rot || 0}"></div>
            <div class="ms3-field"><label>Bundle #</label><input type="number" min="1" step="1" data-ms-pl="bundleNo" value="${selPl.bundleNo || 1}"></div>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:7px">
            <button type="button" class="ms3-btn" data-ms-act="rot90">↻ +90°</button>
            <button type="button" class="ms3-btn" data-ms-act="mirror">⇄ Mirror</button>
            <button type="button" class="ms3-btn ${selPl.locked ? 'on' : ''}" data-ms-act="lock">${selPl.locked ? 'Locked' : 'Lock'}</button>
            <button type="button" class="ms3-btn warn" data-ms-act="unplace">Unplace</button>
          </div>
          ${geom ? `<div style="margin-top:8px;font-size:10.5px;color:#94a3b8">Category: <b style="color:#e2e8f0">${esc(pat.category)}</b> · Area: <b style="color:#e2e8f0">${pat.areaCm2} cm²</b><br>Placed Size: ${ME.roundNum(geom.bounds.w, 1)} × ${ME.roundNum(geom.bounds.h, 1)} cm · Mirror: ${selPl.mirrorX ? 'X' : 'No'}</div>` : ''}
        </div>
      `;
    }

    if (ui.rightTab === 'analytics') {
      return `
        <div class="ms3-box">
          <h4>Marker Analytics</h4>
          <div class="ms3-kpi-grid">
            <div class="ms3-kpi"><small>Efficiency</small><strong style="color:#4ade80">${analytics.efficiencyPct}%</strong></div>
            <div class="ms3-kpi"><small>Waste</small><strong>${analytics.wastePct}%</strong></div>
            <div class="ms3-kpi"><small>Used Area</small><strong style="font-size:11px">${analytics.usedAreaCm2} cm²</strong></div>
            <div class="ms3-kpi"><small>Unused Area</small><strong style="font-size:11px">${analytics.unusedAreaCm2} cm²</strong></div>
            <div class="ms3-kpi"><small>Placed</small><strong>${analytics.placedPieces}/${analytics.totalPieces}</strong></div>
            <div class="ms3-kpi"><small>Garments</small><strong>${analytics.totalGarments}</strong></div>
          </div>
          <div style="margin-top:8px">
            <div style="display:flex;justify-content:space-between;font-size:10px;margin-bottom:2px"><span>Efficiency Ratio</span><span>${analytics.efficiencyPct}%</span></div>
            <div class="ms3-bar-track"><div class="ms3-bar-fill" style="width:${Math.min(100, analytics.efficiencyPct)}%"></div></div>
          </div>
        </div>
        <div class="ms3-box">
          <h4>Consumption by Size</h4>
          ${analytics.consumptionBySize.map(r => `
            <div style="margin-bottom:5px">
              <div style="display:flex;justify-content:space-between;font-size:10px"><span><b>${esc(r.size)}</b> (${r.placed}/${r.total})</span><span>${r.sharePct}% · ${ME.formatLength(r.estLengthCm, project.unit, 1)}</span></div>
              <div class="ms3-bar-track"><div class="ms3-bar-fill" style="width:${r.sharePct}%;background:${ME.getSizeColor(r.size)}"></div></div>
            </div>
          `).join('') || '<div style="color:#94a3b8;font-size:10.5px">No placed pieces yet.</div>'}
        </div>
        ${project.nestingHistory?.length ? `<div class="ms3-box"><h4>Nesting Runs</h4>
          ${project.nestingHistory.slice(0, 5).map(h => `<div style="font-size:10px;border-bottom:1px solid #2e3640;padding:3px 0">${esc(h.strategy)}: <b>${h.efficiencyPct}%</b> · ${ME.formatLength(h.lengthCm, project.unit, 1)} · ${h.placed} pcs (${h.elapsedMs}ms)</div>`).join('')}
        </div>` : ''}
      `;
    }

    if (ui.rightTab === 'cutting') {
      return `
        <div class="ms3-box">
          <h4>Cutting Prep <span class="ms3-pill ${validation.ready ? 'ok' : 'err'}" style="float:right">${validation.ready ? 'READY' : 'CHECK'}</span></h4>
          ${validation.checks.map(c => `
            <div style="border-bottom:1px solid #2e3640;padding:5px 0">
              <div style="display:flex;justify-content:space-between;align-items:center">
                <b style="font-size:11px">${esc(c.label)}</b>
                <span class="ms3-pill ${c.ok ? 'ok' : 'err'}">${c.ok ? 'PASS' : 'FAIL'}</span>
              </div>
              <div style="font-size:10px;color:#94a3b8;margin-top:2px">${esc(c.detail)}</div>
            </div>
          `).join('')}
        </div>
        <div class="ms3-box">
          <h4>Export Adapters</h4>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:5px">
            <button type="button" class="ms3-btn primary" data-ms-act="exp:dxf">DXF</button>
            <button type="button" class="ms3-btn primary" data-ms-act="exp:svg">SVG</button>
            <button type="button" class="ms3-btn primary" data-ms-act="exp:pdf">PDF</button>
            <button type="button" class="ms3-btn" data-ms-act="exp:csv">CSV</button>
            <button type="button" class="ms3-btn" style="grid-column:span 2;justify-content:center" data-ms-act="exp:xlsx">XLSX Material Report</button>
          </div>
        </div>
      `;
    }

    // AI assistant tab
    const det = ME.analyzeMarkerDeterministic(project, project.placements, analytics, bundles, validation);
    return `
      <div class="ms3-box">
        <h4>Marker Assistant</h4>
        <div style="font-size:10.5px;color:#cbd5e1;line-height:1.45;margin-bottom:6px">${esc(ui.aiText || det.summary)}</div>
        <button type="button" class="ms3-btn primary" style="width:100%;justify-content:center" data-ms-act="askAi" ${ui.aiBusy ? 'disabled' : ''}>${ui.aiBusy ? 'Analyzing…' : 'Analyze Marker Layout'}</button>
        ${det.actions.length ? `<div style="display:flex;flex-direction:column;gap:4px;margin-top:7px">${det.actions.map(a =>
          `<button type="button" class="ms3-btn" data-ms-act="${a.id === 'compact' ? 'compact' : 'nest:4'}">${esc(a.label)}</button>`
        ).join('')}</div>` : ''}
      </div>
      <div class="ms3-box">
        <h4>Findings</h4>
        <ul style="margin:0;padding-left:15px;font-size:10.5px;color:#cbd5e1">${det.findings.map(f => `<li style="margin-bottom:4px">${esc(f)}</li>`).join('')}</ul>
      </div>
    `;
  }

  function render() {
    const derived = computeDerived();
    const { analytics, bundles, validation, req } = derived;
    const svg = ME.exportMarkerSVG(project, project.placements, project.autoLength ? 0 : project.markerLengthCm, {
      showGrid: ui.showGrid,
      showRulers: ui.showRulers,
      selectedIds: ui.selectedIds
    });

    container.innerHTML = `
      <div class="ms3-root ${ui.fullscreen ? 'ms3-fullscreen' : ''}">
        <div class="ms3-menubar">
          <span class="ms3-brand">Marker Studio 3000</span>
          ${renderMenus()}
          <div style="flex:1"></div>
          <button type="button" class="ms3-btn" style="height:21px;font-size:10px" data-ms-act="toggleFull">${ui.fullscreen ? 'Exit Full' : 'Fullscreen'}</button>
        </div>

        <div class="ms3-toolbar">
          <button type="button" class="ms3-btn primary" data-ms-act="syncCad" title="Sync patterns from 2D CAD">Sync CAD</button>
          <button type="button" class="ms3-btn" data-ms-act="importFile" title="Import DXF / SVG / JSON">Import</button>
          <button type="button" class="ms3-btn" data-ms-act="exp:json" title="Save JSON Project">Save</button>
          <div class="ms3-tb-sep"></div>
          <button type="button" class="ms3-btn" data-ms-act="undo" ${history.undo.length ? '' : 'disabled'} title="Undo (Ctrl+Z)">↶</button>
          <button type="button" class="ms3-btn" data-ms-act="redo" ${history.redo.length ? '' : 'disabled'} title="Redo (Ctrl+Y)">↷</button>
          <div class="ms3-tb-sep"></div>
          <button type="button" class="ms3-btn" data-ms-act="zoomOut" title="Zoom Out">−</button>
          <button type="button" class="ms3-btn" data-ms-act="zoomFit" title="Fit">${Math.round(ui.zoom * 100)}%</button>
          <button type="button" class="ms3-btn" data-ms-act="zoomIn" title="Zoom In">+</button>
          <button type="button" class="ms3-btn ${ui.panMode ? 'on' : ''}" data-ms-act="togglePan" title="Pan Canvas">Pan</button>
          <div class="ms3-tb-sep"></div>
          <button type="button" class="ms3-btn" data-ms-act="rot90" ${ui.selectedIds.length ? '' : 'disabled'}>↻ 90°</button>
          <button type="button" class="ms3-btn" data-ms-act="mirror" ${ui.selectedIds.length ? '' : 'disabled'}>⇄</button>
          <button type="button" class="ms3-btn" data-ms-act="lock" ${ui.selectedIds.length ? '' : 'disabled'}>Lock</button>
          <button type="button" class="ms3-btn" data-ms-act="dup" ${ui.selectedIds.length ? '' : 'disabled'}>Dup</button>
          <div class="ms3-tb-sep"></div>
          <button type="button" class="ms3-btn ${ui.showGrid ? 'on' : ''}" data-ms-act="toggleGrid">Grid</button>
          <button type="button" class="ms3-btn ${ui.showRulers ? 'on' : ''}" data-ms-act="toggleRulers">Ruler</button>
          <select class="ms3-sel" id="ms3SnapSel" title="Snap step (cm)">
            ${[0, 0.25, 0.5, 1, 2].map(v => `<option value="${v}" ${Number(project.snapCm) === v ? 'selected' : ''}>Snap ${v ? v + 'cm' : 'Off'}</option>`).join('')}
          </select>
          <select class="ms3-sel" id="ms3UnitSel" title="Display unit">
            ${['mm', 'cm', 'in'].map(u => `<option value="${u}" ${project.unit === u ? 'selected' : ''}>${u}</option>`).join('')}
          </select>
          <div class="ms3-tb-sep"></div>
          <button type="button" class="ms3-btn primary" data-ms-act="nest:4">▶ Auto-Nest</button>
          <button type="button" class="ms3-btn" data-ms-act="compact">Compact</button>
          <button type="button" class="ms3-btn" data-ms-act="sendToFit" title="Send pattern pieces to Virtual Fitting 3000">→ Fitting</button>
          <button type="button" class="ms3-btn" data-ms-act="tabR:ai">Assistant</button>
        </div>

        <div class="ms3-lib-strip">${renderPieceStrip(req)}</div>

        <div class="ms3-main">
          <aside class="ms3-side ${ui.leftOpen ? '' : 'collapsed'}">
            <div class="ms3-tabs">
              ${[['sizes', 'Sizes'], ['fabric', 'Fabric'], ['bundles', 'Bundles'], ['patterns', 'Pieces']].map(([k, l]) =>
                `<button type="button" class="${ui.leftTab === k ? 'on' : ''}" data-ms-ltab="${k}">${l}</button>`
              ).join('')}
            </div>
            <div class="ms3-panel-body">${renderLeftPanel(derived)}</div>
          </aside>

          <div class="ms3-canvas-wrap">
            <div class="ms3-canvas-badge">${esc(project.fabric.name)} · Eff ${esc(ME.formatLength(analytics.effectiveWidthCm, project.unit))} · ${validation.ready ? 'OK' : `${validation.violations.overlapPairs.length} Overlap / ${validation.violations.boundaryIssues.length} Bound`}</div>
            <div class="ms3-canvas-stage ${ui.panMode ? 'panning' : ''}" id="ms3Stage">
              <div class="ms3-canvas-inner" style="transform:translate(${ui.panX}px,${ui.panY}px) scale(${ui.zoom})">${svg}</div>
            </div>
            ${ui.toast ? `<div class="ms3-toast ${ui.toastErr ? 'err' : ''}">${esc(ui.toast)}</div>` : ''}
          </div>

          <aside class="ms3-side right ${ui.rightOpen ? '' : 'collapsed'}">
            <div class="ms3-tabs">
              ${[['props', 'Props'], ['analytics', 'Stats'], ['cutting', 'Cut'], ['ai', 'Asst']].map(([k, l]) =>
                `<button type="button" class="${ui.rightTab === k ? 'on' : ''}" data-ms-rtab="${k}">${l}</button>`
              ).join('')}
            </div>
            <div class="ms3-panel-body">${renderRightPanel(derived)}</div>
          </aside>
        </div>

        <div class="ms3-status">
          <span>Total pieces: <b>${analytics.totalPieces}</b></span>
          <span>Total bundles: <b>${bundles.totalBundles}</b></span>
          <span>Placed pieces: <b>${analytics.placedPieces}</b></span>
          ${analytics.unplacedPieces > 0 ? `<span class="warn-txt">Unplaced: <b>${analytics.unplacedPieces}</b></span>` : ''}
          <span>Placed bundles: <b>${bundles.placedBundles}</b></span>
          <span class="eff">Efficiency: <b>${analytics.efficiencyPct}%</b></span>
          <span>Yield: <b>${esc(analytics.avgConsumptionYieldText)}</b></span>
          <span>Width: <b>${esc(ME.formatLength(analytics.fabricWidthCm, project.unit))}</b></span>
          <span>Length: <b>${esc(analytics.markerLengthYieldText)}</b></span>
          <span class="spacer"></span>
          <span>X: <b>${ui.cursorX.toFixed(1)}</b></span>
          <span>Y: <b>${ui.cursorY.toFixed(1)}</b></span>
        </div>

        <input type="file" id="ms3FileInput" accept=".dxf,.svg,.json" hidden>
      </div>
    `;
  }

  function handleAction(act) {
    ui.openMenu = null;
    if (act === 'syncCad') return syncFromHostCad(false);
    if (act === 'sendToFit') {
      if (!project.patterns.length) {
        notify('Add or sync pattern pieces first before sending to Virtual Fitting.', true);
        return;
      }
      if (typeof host.onPatternsChange === 'function') host.onPatternsChange(project.patterns);
      if (typeof host.sendPatternsToFitting === 'function') {
        host.sendPatternsToFitting(project.patterns);
      } else {
        notify('Virtual Fitting handoff is unavailable in this view.', true);
      }
      return;
    }
    if (act === 'importFile') {
      container.querySelector('#ms3FileInput')?.click();
      return;
    }
    if (act === 'newProj') {
      pushUndo();
      project = ME.createDefaultMarkerProject();
      saveProjectToStorage(project);
      if (typeof host.onPatternsChange === 'function') host.onPatternsChange(project.patterns);
      ui.selectedIds = [];
      notify('Reset to blank Marker Studio project.');
      return render();
    }
    if (act === 'undo') return applySnapshot(ME.undoHistory(history, {
      patterns: project.patterns, placements: project.placements, sizeRatios: project.sizeRatios,
      fabric: project.fabric, gapCm: project.gapCm, markerLengthCm: project.markerLengthCm, autoLength: project.autoLength
    }));
    if (act === 'redo') return applySnapshot(ME.redoHistory(history, {
      patterns: project.patterns, placements: project.placements, sizeRatios: project.sizeRatios,
      fabric: project.fabric, gapCm: project.gapCm, markerLengthCm: project.markerLengthCm, autoLength: project.autoLength
    }));
    if (act === 'zoomIn') { ui.zoom = Math.min(8, ui.zoom * 1.25); return render(); }
    if (act === 'zoomOut') { ui.zoom = Math.max(0.25, ui.zoom / 1.25); return render(); }
    if (act === 'zoomFit') { ui.zoom = 1; ui.panX = 0; ui.panY = 0; return render(); }
    if (act === 'togglePan') { ui.panMode = !ui.panMode; return render(); }
    if (act === 'toggleGrid') { ui.showGrid = !ui.showGrid; return render(); }
    if (act === 'toggleRulers') { ui.showRulers = !ui.showRulers; return render(); }
    if (act === 'toggleLeft') { ui.leftOpen = !ui.leftOpen; return render(); }
    if (act === 'toggleRight') { ui.rightOpen = !ui.rightOpen; return render(); }
    if (act === 'toggleFull') { ui.fullscreen = !ui.fullscreen; return render(); }
    if (act === 'rot90') return rotateSelected(90);
    if (act === 'rot180') return rotateSelected(180);
    if (act === 'mirror') return mirrorSelected();
    if (act === 'lock') return toggleLockSelected();
    if (act === 'hide') return toggleHideSelected();
    if (act === 'dup') return duplicateSelected();
    if (act === 'unplace') return unplaceSelected();
    if (act === 'compact') return runCompact();
    if (act === 'clearFilter') { ui.sizeFilter = ''; return render(); }
    if (act === 'askAi') return askAiAssistant();
    if (act.startsWith('nest:')) return runNest(Number(act.split(':')[1]) || 4);
    if (act.startsWith('exp:')) return doExport(act.split(':')[1]);
    if (act.startsWith('unit:')) {
      project.unit = act.split(':')[1];
      saveProjectToStorage(project);
      return render();
    }
    if (act.startsWith('tab:')) { ui.leftTab = act.split(':')[1]; ui.leftOpen = true; return render(); }
    if (act.startsWith('tabR:')) { ui.rightTab = act.split(':')[1]; ui.rightOpen = true; return render(); }
    if (act === 'addSize') {
      const inp = container.querySelector('#ms3NewSize');
      const val = String(inp?.value || '').trim().toUpperCase();
      if (!val || project.sizes.includes(val)) return;
      pushUndo();
      project.sizes.push(val);
      project.sizeRatios[val] = 1;
      saveProjectToStorage(project);
      return render();
    }
    if (act === 'applyRatios') {
      pushUndo();
      project.placements = ME.expandPlacementsFromRequirements(project, project.placements);
      const res = ME.runAutoNesting(project, { runs: 3 });
      project.placements = res.placements;
      if (project.autoLength) project.markerLengthCm = res.markerLengthCm;
      saveProjectToStorage(project);
      notify(`Updated requirements & nested: ${res.placedCount} placed (${res.efficiencyPct}%).`);
      return render();
    }
  }

  // Event delegation
  const onClick = e => {
    const menuBtn = e.target.closest('[data-ms-menu]');
    if (menuBtn) {
      const id = menuBtn.dataset.msMenu;
      ui.openMenu = ui.openMenu === id ? null : id;
      return render();
    }
    const actBtn = e.target.closest('[data-ms-act]');
    if (actBtn) return handleAction(actBtn.dataset.msAct);

    const ltab = e.target.closest('[data-ms-ltab]');
    if (ltab) { ui.leftTab = ltab.dataset.msLtab; return render(); }

    const rtab = e.target.closest('[data-ms-rtab]');
    if (rtab) { ui.rightTab = rtab.dataset.msRtab; return render(); }

    const delSz = e.target.closest('[data-ms-delsize]');
    if (delSz) {
      const sz = delSz.dataset.msDelsize;
      pushUndo();
      project.sizes = project.sizes.filter(s => s !== sz);
      delete project.sizeRatios[sz];
      project.placements = project.placements.filter(p => p.size !== sz);
      saveProjectToStorage(project);
      return render();
    }

    const delPat = e.target.closest('[data-ms-delpat]');
    if (delPat) {
      const pid = delPat.dataset.msDelpat;
      pushUndo();
      project.patterns = project.patterns.filter(p => p.id !== pid);
      project.placements = project.placements.filter(p => p.patternId !== pid);
      saveProjectToStorage(project);
      if (typeof host.onPatternsChange === 'function') host.onPatternsChange(project.patterns);
      return render();
    }

    const pfilter = e.target.closest('[data-ms-pfilter]');
    if (pfilter) {
      const [pid, sz] = pfilter.dataset.msPfilter.split('::');
      ui.selectedPatternId = pid;
      ui.sizeFilter = ui.sizeFilter === sz ? '' : sz;
      ui.selectedIds = project.placements.filter(pl => pl.patternId === pid && pl.size === sz && pl.placed).map(pl => pl.id);
      return render();
    }

    const pcard = e.target.closest('[data-ms-patcard]');
    if (pcard) {
      ui.selectedPatternId = pcard.dataset.msPatcard;
      return render();
    }

    if (ui.openMenu) {
      ui.openMenu = null;
      render();
    }
  };

  const onChange = e => {
    const t = e.target;
    if (t.id === 'ms3FileInput') {
      const f = t.files?.[0];
      if (f) handleImportFile(f);
      t.value = '';
      return;
    }
    if (t.id === 'ms3SnapSel') { project.snapCm = Number(t.value) || 0; saveProjectToStorage(project); return; }
    if (t.id === 'ms3UnitSel') { project.unit = t.value; saveProjectToStorage(project); return render(); }
    if (t.dataset.msRatio) {
      project.sizeRatios[t.dataset.msRatio] = Math.max(0, Math.round(Number(t.value) || 0));
      saveProjectToStorage(project);
      return render();
    }
    if (t.dataset.msProj) {
      const k = t.dataset.msProj;
      project[k] = (k === 'gapCm' || k === 'markerLengthCm') ? Math.max(0, Number(t.value) || 0) : t.value;
      saveProjectToStorage(project);
      return render();
    }
    if (t.dataset.msProjChk) {
      project[t.dataset.msProjChk] = t.checked;
      saveProjectToStorage(project);
      return render();
    }
    if (t.dataset.msFab) {
      const k = t.dataset.msFab;
      const numKeys = ['widthCm', 'effectiveWidthCm', 'thicknessMm', 'inventoryMeters', 'stripeRepeatCm', 'plaidRepeatCm', 'pricePerMeter'];
      project.fabric[k] = numKeys.includes(k) ? Math.max(0, Number(t.value) || 0) : t.value;
      if (k === 'widthCm' && project.fabric.effectiveWidthCm > project.fabric.widthCm) {
        project.fabric.effectiveWidthCm = Math.max(10, project.fabric.widthCm - 2);
      }
      saveProjectToStorage(project);
      return render();
    }
    if (t.dataset.msPat) {
      const [pid, k] = t.dataset.msPat.split(':');
      const pat = project.patterns.find(p => p.id === pid);
      if (pat) {
        pat[k] = k === 'qtyPerGarment' ? Math.max(1, Math.round(Number(t.value) || 1)) : t.value;
        saveProjectToStorage(project);
        render();
      }
      return;
    }
    if (t.dataset.msPatchk) {
      const [pid, k] = t.dataset.msPatchk.split(':');
      const pat = project.patterns.find(p => p.id === pid);
      if (pat) {
        pat[k] = t.checked;
        saveProjectToStorage(project);
        render();
      }
      return;
    }
    if (t.dataset.msPl && ui.selectedIds.length === 1) {
      const pl = project.placements.find(p => p.id === ui.selectedIds[0]);
      if (pl && !pl.locked) {
        pushUndo();
        const k = t.dataset.msPl;
        pl[k] = Number(t.value) || 0;
        saveProjectToStorage(project);
        render();
      }
    }
  };

  function svgPointFromEvent(svg, ev) {
    const pt = svg.createSVGPoint();
    pt.x = ev.clientX;
    pt.y = ev.clientY;
    const ctm = svg.getScreenCTM();
    return ctm ? pt.matrixTransform(ctm.inverse()) : { x: 0, y: 0 };
  }

  const onPointerDown = e => {
    const stage = e.target.closest('#ms3Stage');
    if (!stage) return;
    const svg = stage.querySelector('svg');
    if (!svg) return;

    if (ui.panMode || e.button === 1) {
      drag = { mode: 'pan', startClientX: e.clientX, startClientY: e.clientY, origPanX: ui.panX, origPanY: ui.panY };
      try { stage.setPointerCapture(e.pointerId); } catch {}
      return;
    }

    const pieceG = e.target.closest('[data-ms-id]');
    if (!pieceG) {
      ui.selectedIds = [];
      render();
      return;
    }

    const id = pieceG.dataset.msId;
    const pl = project.placements.find(p => p.id === id);
    if (!pl) return;

    if (e.shiftKey) {
      ui.selectedIds = ui.selectedIds.includes(id)
        ? ui.selectedIds.filter(x => x !== id)
        : [...ui.selectedIds, id];
    } else {
      ui.selectedIds = [id];
    }
    ui.selectedPatternId = pl.patternId;

    if (pl.locked) {
      render();
      return;
    }

    const pt = svgPointFromEvent(svg, e);
    pushUndo();
    drag = {
      mode: 'piece',
      id,
      g: pieceG,
      svg,
      startX: pt.x,
      startY: pt.y,
      origX: pl.x,
      origY: pl.y,
      curX: pl.x,
      curY: pl.y,
      moved: false
    };
    try { stage.setPointerCapture(e.pointerId); } catch {}
    e.preventDefault();
  };

  const onPointerMove = e => {
    const stage = container.querySelector('#ms3Stage');
    const svg = stage?.querySelector('svg');
    if (svg) {
      const pt = svgPointFromEvent(svg, e);
      ui.cursorX = Math.max(0, pt.x);
      ui.cursorY = Math.max(0, pt.y);
      const status = container.querySelector('.ms3-status');
      if (status) {
        const bs = status.querySelectorAll('span b');
        if (bs.length >= 2) {
          bs[bs.length - 2].textContent = ui.cursorX.toFixed(1);
          bs[bs.length - 1].textContent = ui.cursorY.toFixed(1);
        }
      }
    }
    if (!drag) return;
    if (drag.mode === 'pan') {
      ui.panX = drag.origPanX + (e.clientX - drag.startClientX);
      ui.panY = drag.origPanY + (e.clientY - drag.startClientY);
      const inner = stage?.querySelector('.ms3-canvas-inner');
      if (inner) inner.style.transform = `translate(${ui.panX}px,${ui.panY}px) scale(${ui.zoom})`;
      return;
    }
    const cur = svgPointFromEvent(drag.svg, e);
    const patMap = new Map(project.patterns.map(p => [p.id, p]));
    const pl = project.placements.find(p => p.id === drag.id);
    const pat = pl ? patMap.get(pl.patternId) : null;
    const rawX = Math.max(0, drag.origX + (cur.x - drag.startX));
    const rawY = Math.max(0, drag.origY + (cur.y - drag.startY));
    const h = pat ? ME.getOrientedGeometry(pat, pl).bounds.h : 0;
    const snapped = ME.snapPlacement(
      { id: drag.id, x: rawX, y: rawY, h },
      [],
      project.fabric,
      { snapCm: project.snapCm, gapCm: project.gapCm }
    );
    drag.curX = snapped.x;
    drag.curY = snapped.y;
    drag.moved = true;
    drag.g.setAttribute('transform', `translate(${(snapped.x - drag.origX).toFixed(2)},${(snapped.y - drag.origY).toFixed(2)})`);
  };

  const onPointerUp = () => {
    if (!drag) return;
    const d = drag;
    drag = null;
    if (d.mode === 'piece') {
      const pl = project.placements.find(p => p.id === d.id);
      if (pl && d.moved) {
        pl.x = d.curX;
        pl.y = d.curY;
        if (project.autoLength) {
          project.markerLengthCm = ME.analyzeMarkerEfficiency(project, project.placements, 0).markerLengthCm;
        }
        saveProjectToStorage(project);
      }
      render();
    }
  };

  const onWheel = e => {
    const stage = e.target.closest('#ms3Stage');
    if (!stage) return;
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.15 : 0.87;
    ui.zoom = Math.max(0.25, Math.min(8, ui.zoom * factor));
    const inner = stage.querySelector('.ms3-canvas-inner');
    if (inner) inner.style.transform = `translate(${ui.panX}px,${ui.panY}px) scale(${ui.zoom})`;
    const fitBtn = container.querySelector('[data-ms-act="zoomFit"]');
    if (fitBtn) fitBtn.textContent = `${Math.round(ui.zoom * 100)}%`;
  };

  const onDblClick = e => {
    const pieceG = e.target.closest('[data-ms-id]');
    if (!pieceG) return;
    ui.selectedIds = [pieceG.dataset.msId];
    rotateSelected(90);
  };

  const onKeyDown = e => {
    if (!container.isConnected || !container.offsetParent) return;
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target?.tagName)) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      handleAction(e.shiftKey ? 'redo' : 'undo');
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      handleAction('redo');
      return;
    }
    if (e.key.toLowerCase() === 'r' && ui.selectedIds.length) {
      e.preventDefault();
      rotateSelected(90);
      return;
    }
    if (e.key === 'Delete' && ui.selectedIds.length) {
      e.preventDefault();
      unplaceSelected();
      return;
    }
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key) && ui.selectedIds.length) {
      e.preventDefault();
      const step = e.shiftKey ? 2 : 0.5;
      const dx = e.key === 'ArrowRight' ? step : e.key === 'ArrowLeft' ? -step : 0;
      const dy = e.key === 'ArrowDown' ? step : e.key === 'ArrowUp' ? -step : 0;
      pushUndo();
      for (const id of ui.selectedIds) {
        const pl = project.placements.find(p => p.id === id);
        if (pl && !pl.locked) {
          pl.x = Math.max(0, ME.roundNum(pl.x + dx, 2));
          pl.y = Math.max(0, ME.roundNum(pl.y + dy, 2));
        }
      }
      saveProjectToStorage(project);
      render();
    }
  };

  container.addEventListener('click', onClick);
  container.addEventListener('change', onChange);
  container.addEventListener('pointerdown', onPointerDown);
  container.addEventListener('pointermove', onPointerMove);
  container.addEventListener('pointerup', onPointerUp);
  container.addEventListener('pointercancel', onPointerUp);
  container.addEventListener('wheel', onWheel, { passive: false });
  container.addEventListener('dblclick', onDblClick);
  window.addEventListener('keydown', onKeyDown);

  render();

  return {
    destroy() {
      clearTimeout(ui.toastTimer);
      container.removeEventListener('click', onClick);
      container.removeEventListener('change', onChange);
      container.removeEventListener('pointerdown', onPointerDown);
      container.removeEventListener('pointermove', onPointerMove);
      container.removeEventListener('pointerup', onPointerUp);
      container.removeEventListener('pointercancel', onPointerUp);
      container.removeEventListener('wheel', onWheel);
      container.removeEventListener('dblclick', onDblClick);
      window.removeEventListener('keydown', onKeyDown);
    },
    getProject: () => project,
    syncFromHostCad: () => syncFromHostCad(false)
  };
}
