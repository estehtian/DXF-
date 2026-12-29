// Virtual Fitting 3000 Interactive 3D & 2D Split Workspace
// Self-contained ES module mounting inside ENG 3000 -> Virtual Fitting.

import * as FE from './fitting-engine.js';
import * as ME from './marker-engine.js';

const STORAGE_KEY = 'aguscad:vfit3000:v1';
const MAX_FILE_BYTES = 10 * 1024 * 1024;

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isSafeImageDataUrl(u) {
  return typeof u === 'string' && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/i.test(u);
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

function localDownload(content, filename, mime) {
  const blob = content instanceof Uint8Array
    ? new Blob([content], { type: mime })
    : new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function loadSavedProject() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw || raw.length > MAX_FILE_BYTES) return null;
    const p = safeJsonParse(raw);
    if (p && Array.isArray(p.panels) && p.panels.length) {
      return FE.createDefaultFittingProject(p);
    }
  } catch {}
  return null;
}

function saveProject(p) {
  try {
    p.updatedAt = new Date().toISOString();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
  } catch {}
}

function injectStyles() {
  if (document.getElementById('vf3000-styles')) return;
  const st = document.createElement('style');
  st.id = 'vf3000-styles';
  st.textContent = `
.vf3-root{display:flex;flex-direction:column;height:calc(100vh - 185px);min-height:620px;background:#191d22;color:#e5e9f0;border:1px solid #303843;border-radius:8px;overflow:hidden;font:12px/1.35 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif}
.vf3-root.full{position:fixed;inset:0;z-index:910;height:100vh;border-radius:0;border:0}
.vf3-menubar{display:flex;align-items:center;gap:4px;background:#111418;border-bottom:1px solid #2b323c;padding:0 8px;height:30px;flex-shrink:0}
.vf3-brand{font-weight:700;font-size:11.5px;color:#38bdf8;margin-right:8px;white-space:nowrap}
.vf3-mbtn{background:transparent;border:1px solid transparent;color:#cbd5e1;font-size:11px;padding:3px 7px;border-radius:3px;cursor:pointer}
.vf3-mbtn:hover{background:#232a33;color:#fff}
.vf3-sim-btn{background:#0369a1;border:1px solid #38bdf8;color:#fff;font-size:11px;font-weight:700;padding:3px 10px;border-radius:3px;cursor:pointer;display:inline-flex;align-items:center;gap:5px;white-space:nowrap}
.vf3-sim-btn.running{background:#15803d;border-color:#4ade80}
.vf3-btn{display:inline-flex;align-items:center;justify-content:center;gap:4px;background:#262d36;border:1px solid #3c4654;color:#e2e8f0;font-size:11px;padding:3px 7px;border-radius:3px;cursor:pointer;white-space:nowrap}
.vf3-btn:hover:not(:disabled){background:#343e4a;border-color:#64748b}
.vf3-btn.on{background:#0284c7;border-color:#38bdf8;color:#fff}
.vf3-btn.primary{background:#0369a1;border-color:#38bdf8;color:#fff;font-weight:600}
.vf3-btn.danger{background:#7f1d1d;border-color:#ef4444;color:#fecaca}
.vf3-btn:disabled{opacity:.42;cursor:not-allowed}
.vf3-body{display:flex;flex:1;min-height:0;overflow:hidden}
.vf3-side{width:215px;flex-shrink:0;background:#181c21;border-right:1px solid #2b323c;display:flex;flex-direction:column;min-height:0}
.vf3-side.right{width:265px;border-right:0;border-left:1px solid #2b323c}
.vf3-side.collapsed{display:none}
.vf3-side-head{padding:6px 9px;font-size:10.5px;font-weight:700;color:#94a3b8;text-transform:uppercase;letter-spacing:.04em;background:#13161a;border-bottom:1px solid #2b323c;display:flex;justify-content:space-between;align-items:center}
.vf3-tabs{display:flex;background:#13161a;border-bottom:1px solid #2b323c;flex-shrink:0}
.vf3-tabs button{flex:1;background:transparent;border:0;border-bottom:2px solid transparent;color:#94a3b8;font-size:10px;font-weight:600;padding:6px 2px;cursor:pointer}
.vf3-tabs button.on{color:#38bdf8;border-bottom-color:#38bdf8;background:#1c222a}
.vf3-scroll{flex:1;overflow-y:auto;padding:8px;display:flex;flex-direction:column;gap:8px}
.vf3-card{background:#12161b;border:1px solid #2a313b;border-radius:4px;padding:7px}
.vf3-card h4{margin:0 0 5px;font-size:10.5px;color:#7dd3fc;text-transform:uppercase;letter-spacing:.03em}
.vf3-lib-item{display:flex;align-items:center;justify-content:space-between;width:100%;background:#1e242c;border:1px solid #303945;color:#e2e8f0;padding:5px 7px;border-radius:3px;cursor:pointer;font-size:11px;text-align:left;margin-bottom:4px}
.vf3-lib-item:hover,.vf3-lib-item.on{border-color:#38bdf8;background:#1e3a5f}
.vf3-split{flex:1;min-width:0;display:grid;grid-template-columns:1.25fr 1fr;gap:0;overflow:hidden}
.vf3-pane3d{position:relative;background:#9ca3af;border-right:2px solid #13161a;overflow:hidden;min-width:0;min-height:0}
.vf3-canvas-mount{position:absolute;inset:0}
.vf3-vtools{position:absolute;top:8px;left:8px;z-index:10;display:flex;flex-direction:column;gap:3px}
.vf3-vtools .vf3-btn{background:#1b2027;border-color:#3d4755;font-size:10px;padding:3px 6px}
.vf3-vtools .vf3-btn.on{background:#0284c7;border-color:#38bdf8}
.vf3-hud-top{position:absolute;top:8px;right:8px;z-index:10;background:rgba(15,23,42,.86);border:1px solid #475569;color:#e2e8f0;padding:3px 8px;border-radius:4px;font-size:10.5px;font-family:ui-monospace,Consolas,monospace}
.vf3-pane2d{position:relative;background:#262b32;display:flex;flex-direction:column;min-width:0;min-height:0}
.vf3-pane2d-head{display:flex;justify-content:space-between;align-items:center;padding:4px 8px;background:#15191e;border-bottom:1px solid #2e3640;font-size:10.5px;color:#cbd5e1;flex-shrink:0}
.vf3-pane2d-stage{flex:1;overflow:hidden;position:relative;background-color:#d4d8dd;background-image:linear-gradient(#c3c8cf 1px,transparent 1px),linear-gradient(90deg,#c3c8cf 1px,transparent 1px);background-size:20px 20px}
.vf3-field{display:flex;flex-direction:column;gap:2px;margin-bottom:5px}
.vf3-field label{font-size:10px;color:#94a3b8;font-weight:600}
.vf3-field input,.vf3-field select{background:#0f172a;border:1px solid #334155;color:#f1f5f9;font-size:11px;padding:4px 6px;border-radius:3px}
.vf3-row2{display:grid;grid-template-columns:1fr 1fr;gap:5px}
.vf3-kpi-grid{display:grid;grid-template-columns:1fr 1fr;gap:4px}
.vf3-kpi{background:#0f172a;border:1px solid #2a313b;border-radius:3px;padding:4px 6px}
.vf3-kpi small{display:block;font-size:9px;color:#94a3b8}
.vf3-kpi strong{font-size:12px;color:#f8fafc;font-family:ui-monospace,Consolas,monospace}
.vf3-pill{display:inline-block;padding:1px 5px;border-radius:3px;font-size:9.5px;font-weight:700}
.vf3-pill.ok{background:#14532d;color:#86efac}
.vf3-pill.warn{background:#78350f;color:#fde68a}
.vf3-pill.err{background:#7f1d1d;color:#fca5a5}
.vf3-status{display:flex;flex-wrap:wrap;gap:12px;background:#111418;border-top:1px solid #2b323c;padding:4px 10px;font-size:10.5px;font-family:ui-monospace,Consolas,monospace;color:#cbd5e1;flex-shrink:0}
.vf3-status b{color:#fff}
.vf3-photo-preview{width:100%;max-height:200px;object-fit:contain;background:#0f172a;border:1px solid #334155;border-radius:3px}
@media(max-width:960px){.vf3-split{grid-template-columns:1fr;grid-template-rows:1.2fr 0.8fr}.vf3-pane3d{border-right:0;border-bottom:2px solid #13161a}.vf3-side{width:185px}.vf3-side.right{width:225px}}
@media(max-width:720px){.vf3-body{flex-direction:column}.vf3-side,.vf3-side.right{width:100%;max-height:190px;border-right:0;border-left:0;border-bottom:1px solid #2b323c}}
`;
  document.head.appendChild(st);
}

async function importThree() {
  const tryMod = async (bare, fb) => {
    for (const s of [bare, fb]) {
      try { return await import(s); } catch {}
    }
    throw new Error('Failed to load ' + bare);
  };
  const [THREE, orbit, env] = await Promise.all([
    tryMod('three', '/vendor/three/build/three.module.js'),
    tryMod('three/addons/controls/OrbitControls.js', '/vendor/three/examples/jsm/controls/OrbitControls.js'),
    tryMod('three/addons/environments/RoomEnvironment.js', '/vendor/three/examples/jsm/environments/RoomEnvironment.js')
  ]);
  return { THREE, OrbitControls: orbit.OrbitControls, RoomEnvironment: env.RoomEnvironment };
}

function detectSoftwareGl() {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const gpu = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createProceduralFabricTexture(THREE, patternType, colorHex, scale, maxAniso) {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = colorHex || '#2563eb';
  ctx.fillRect(0, 0, size, size);

  if (patternType === 'twill') {
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 2;
    for (let i = -size; i < size * 2; i += 6) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + size, size); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.12)';
    for (let i = -size; i < size * 2; i += 12) {
      ctx.beginPath(); ctx.moveTo(i + 3, 0); ctx.lineTo(i + size + 3, size); ctx.stroke();
    }
  } else if (patternType === 'knit') {
    ctx.strokeStyle = 'rgba(255,255,255,0.07)';
    ctx.lineWidth = 1.5;
    for (let x = 0; x < size; x += 8) {
      for (let y = 0; y < size; y += 10) {
        ctx.beginPath();
        ctx.moveTo(x, y); ctx.lineTo(x + 4, y + 7); ctx.lineTo(x + 8, y);
        ctx.stroke();
      }
    }
  } else if (patternType === 'stripe') {
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    for (let x = 0; x < size; x += 28) ctx.fillRect(x, 0, 8, size);
  } else if (patternType === 'plaid') {
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    for (let i = 0; i < size; i += 48) { ctx.fillRect(i, 0, 8, size); ctx.fillRect(0, i, size, 8); }
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    for (let i = 24; i < size; i += 48) { ctx.fillRect(i, 0, 3, size); ctx.fillRect(0, i, size, 3); }
  } else if (patternType === 'satin') {
    const g = ctx.createLinearGradient(0, 0, size, size);
    g.addColorStop(0, 'rgba(255,255,255,0.16)');
    g.addColorStop(0.5, 'rgba(255,255,255,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.14)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  } else {
    // subtle plain weave
    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    for (let i = 0; i < size; i += 6) {
      ctx.fillRect(0, i, size, 1);
      ctx.fillRect(i, 0, 1, size);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  const rep = Math.max(1, Number(scale) || 2);
  tex.repeat.set(rep, rep);
  tex.anisotropy = Math.min(8, maxAniso || 1);
  return tex;
}

function buildProceduralMannequin(THREE, collider, avatarCfg = null) {
  const g = new THREE.Group();
  const safeHex = (h, fb) => (typeof h === 'string' && /^#[0-9a-fA-F]{6}$/.test(h) ? h : fb);
  const skinColor = safeHex(avatarCfg?.skinColor, '#dcc7b8');
  const hairColor = safeHex(avatarCfg?.hairColor, '#2f2219');
  const eyeColor = safeHex(avatarCfg?.eyeColor, '#3b2e26');
  const hairStyle = avatarCfg?.hairStyle || 'none';
  const skinMat = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.56, metalness: 0.04 });
  const jointMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.42, metalness: 0.35 });
  const standMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.36, metalness: 0.65 });

  let headPos = null;
  for (const pr of collider.primitives) {
    let mesh = null;
    if (pr.type === 'ellipsoid') {
      const geo = new THREE.SphereGeometry(1, 20, 16);
      mesh = new THREE.Mesh(geo, skinMat);
      mesh.position.set(pr.cx, pr.cy, pr.cz);
      mesh.scale.set(pr.rx, pr.ry, pr.rz);
      if (pr.id === 'head' || (!headPos && pr.cy > collider.heightM * 0.85)) {
        headPos = { cx: pr.cx, cy: pr.cy, cz: pr.cz, rx: pr.rx, ry: pr.ry, rz: pr.rz };
      }
    } else if (pr.type === 'cylinderY') {
      const h = Math.max(0.05, pr.yMax - pr.yMin);
      mesh = new THREE.Mesh(new THREE.CylinderGeometry(pr.r * 0.94, pr.r * 1.04, h, 18), skinMat);
      mesh.position.set(pr.cx, (pr.yMin + pr.yMax) * 0.5, pr.cz);
    } else if (pr.type === 'capsule') {
      const a = new THREE.Vector3(pr.ax, pr.ay, pr.az);
      const b = new THREE.Vector3(pr.bx, pr.by, pr.bz);
      const dir = b.clone().sub(a);
      const len = Math.max(0.05, dir.length());
      mesh = new THREE.Mesh(new THREE.CapsuleGeometry(pr.r * 0.92, Math.max(0.01, len - pr.r * 1.4), 8, 16), skinMat);
      mesh.position.copy(a).add(b).multiplyScalar(0.5);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    }
    if (mesh) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      g.add(mesh);
    }
  }

  // Optional eyes & hair transferred from Real Avatar 3D
  if (headPos && avatarCfg) {
    const scleraMat = new THREE.MeshStandardMaterial({ color: 0xf8f9fa, roughness: 0.15 });
    const irisMat = new THREE.MeshStandardMaterial({ color: eyeColor, roughness: 0.2 });
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(headPos.rx * 0.15, 10, 8), scleraMat);
      eye.position.set(headPos.cx + sx * headPos.rx * 0.34, headPos.cy + headPos.ry * 0.12, headPos.cz + headPos.rz * 0.86);
      const iris = new THREE.Mesh(new THREE.SphereGeometry(headPos.rx * 0.08, 8, 6), irisMat);
      iris.position.set(0, 0, headPos.rx * 0.11);
      eye.add(iris);
      g.add(eye);
    }
    if (hairStyle !== 'none') {
      const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.72, metalness: 0.04 });
      const cap = new THREE.Mesh(new THREE.SphereGeometry(headPos.rx * 1.06, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat);
      cap.scale.set(1.0, headPos.ry / Math.max(0.05, headPos.rx) * 1.02, headPos.rz / Math.max(0.05, headPos.rx) * 1.04);
      cap.position.set(headPos.cx, headPos.cy + headPos.ry * 0.1, headPos.cz - headPos.rz * 0.04);
      cap.castShadow = true;
      g.add(cap);
      if (hairStyle === 'bun') {
        const bun = new THREE.Mesh(new THREE.SphereGeometry(headPos.rx * 0.44, 14, 12), hairMat);
        bun.position.set(headPos.cx, headPos.cy + headPos.ry * 0.18, headPos.cz - headPos.rz * 1.15);
        bun.castShadow = true;
        g.add(bun);
      }
    }
  }

  // Grounded dress-form pedestal base disc under feet
  const baseDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.20, 0.015, 28), standMat);
  baseDisc.position.set(0, 0.0075, 0);
  baseDisc.receiveShadow = true;
  g.add(baseDisc);

  // Subtle shoulder/neck collar trim ring
  const trim = new THREE.Mesh(new THREE.TorusGeometry(collider.neckR * 1.05, 0.004, 8, 24), jointMat);
  trim.rotation.x = Math.PI / 2;
  trim.position.set(0, collider.landmarks.shoulderY + 0.015, 0);
  g.add(trim);

  return g;
}

export function mountVirtualFitting3000(container, host = {}) {
  injectStyles();

  let project = loadSavedProject() || FE.createDefaultFittingProject({
    measurements: typeof host.getMeasurements === 'function' ? host.getMeasurements() : {}
  });

  const ui = {
    leftOpen: true,
    rightOpen: true,
    rightTab: 'fit', // seams | fabric | fit | vars | ai | photo
    fullscreen: false,
    simRunning: false,
    wireframe: false,
    showAvatar: true,
    showGarment: true,
    showSeams3d: true,
    heatMap: 'none', // none | strain | clearance
    pose: 'standing', // standing | side | walk
    patternType: 'solid',
    selectedPanelId: '',
    aiText: '',
    photoConsent: false,
    photoDataUrl: '',
    photoBeforeAfter: false,
    webglReady: false,
    webglErr: '',
    statusMsg: 'Ready'
  };

  let avatarCfg = typeof host.getRealAvatarConfig === 'function' ? host.getRealAvatarConfig() : null;
  let collider = FE.buildAvatarCollider(project.measurements);
  let sim = FE.createClothSimulation(
    project.panels,
    project.seams,
    collider,
    FE.FABRIC_PRESETS[project.fabricId] || FE.FABRIC_PRESETS.cotton,
    project.quality
  );
  // Pre-settle 25 steps so garment starts nicely draped immediately
  for (let i = 0; i < 25; i++) FE.stepClothSimulation(sim, 1 / 60);

  let threeCtx = null;
  let disposed = false;
  let rafId = 0;
  let timerId = 0;
  let isSoftwareGl = false;

  function buildSimulation() {
    collider = FE.buildAvatarCollider(project.measurements);
    const preset = { ...(FE.FABRIC_PRESETS[project.fabricId] || FE.FABRIC_PRESETS.cotton) };
    sim = FE.createClothSimulation(project.panels, project.seams, collider, preset, project.quality);
    for (let i = 0; i < 18; i++) FE.stepClothSimulation(sim, 1 / 60);
    rebuild3DGroups();
    saveProject(project);
    renderUiChrome();
  }

  function syncMeasurementsFromHost(silent = false) {
    if (typeof host.getMeasurements !== 'function') return;
    const hm = host.getMeasurements();
    for (const [k, v] of Object.entries(hm || {})) {
      if (Number(v) > 0) project.measurements[k] = Number(v);
    }
    buildSimulation();
    if (!silent) {
      ui.statusMsg = 'Synced measurements from active profile.';
      renderUiChrome();
    }
  }

  function syncPatternsFromHostCad() {
    const stats = typeof host.getCadPieceStats === 'function' ? host.getCadPieceStats() : [];
    if (!stats.length) {
      ui.statusMsg = 'No 2D CAD pieces available. Load a starter template or import DXF/SVG.';
      renderUiChrome();
      return;
    }
    const raw = stats.map((st, idx) => ME.buildMarkerPieceFromCadStat(st, idx));
    project.panels = FE.buildGarmentPanelsFromPatterns(raw);
    project.seams = FE.detectDefaultSeams(project.panels);
    FE.recordRevision(project, `Synced ${project.panels.length} CAD pieces`);
    buildSimulation();
    ui.statusMsg = `Synced ${project.panels.length} pattern panel(s) from 2D CAD.`;
    renderUiChrome();
  }

  function syncPatternsFromMarkerStudio(explicitPatterns = null) {
    const raw = Array.isArray(explicitPatterns) && explicitPatterns.length
      ? explicitPatterns
      : (typeof host.getMarkerPatterns === 'function' ? host.getMarkerPatterns() : []);
    if (!raw.length) {
      ui.statusMsg = 'No Marker Studio patterns available yet. Create or import patterns in Marker Studio.';
      renderUiChrome();
      return;
    }
    project.panels = FE.buildGarmentPanelsFromPatterns(raw);
    project.seams = FE.detectDefaultSeams(project.panels);
    FE.recordRevision(project, `Synced ${project.panels.length} Marker pieces`);
    buildSimulation();
    ui.statusMsg = `Synced ${project.panels.length} pattern panel(s) from Marker Studio 3000.`;
    renderUiChrome();
  }

  function handlePatternImport(file) {
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      ui.statusMsg = 'File too large (max 10 MB).';
      renderUiChrome();
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = String(reader.result || '');
        const lower = String(file.name || '').toLowerCase();
        if (lower.endsWith('.json')) {
          const parsed = safeJsonParse(text);
          if (!Array.isArray(parsed.panels)) throw new Error('Invalid Virtual Fitting JSON.');
          project = FE.createDefaultFittingProject(parsed);
          buildSimulation();
          ui.statusMsg = `Loaded project "${project.name}".`;
          renderUiChrome();
          return;
        }
        const imported = lower.endsWith('.svg')
          ? ME.parseSVGPatterns(text, { scale: 1 })
          : lower.endsWith('.dxf')
            ? ME.parseDXFPatterns(text, { unit: 'mm', flipY: true })
            : [];
        if (!imported.length) throw new Error('No closed pattern polygons found.');
        project.panels = FE.buildGarmentPanelsFromPatterns(imported);
        project.seams = FE.detectDefaultSeams(project.panels);
        FE.recordRevision(project, `Imported ${file.name}`);
        buildSimulation();
        ui.statusMsg = `Imported ${project.panels.length} panel(s) from ${file.name}.`;
        renderUiChrome();
      } catch (err) {
        ui.statusMsg = String(err?.message || err);
        renderUiChrome();
      }
    };
    reader.readAsText(file);
  }

  async function handleAvatarUpload(file) {
    if (!file) return;
    if (typeof host.loadAvatarFile !== 'function') {
      ui.statusMsg = 'Avatar loader unavailable.';
      renderUiChrome();
      return;
    }
    try {
      const res = await host.loadAvatarFile(file);
      if (!res?.supported || !res.object3d) {
        ui.statusMsg = res?.limitationEn || 'Avatar format unsupported for direct 3D display.';
        renderUiChrome();
        return;
      }
      if (threeCtx) {
        if (threeCtx.customAvatar) threeCtx.scene.remove(threeCtx.customAvatar);
        threeCtx.customAvatar = res.object3d;
        threeCtx.scene.add(res.object3d);
        if (threeCtx.procAvatar) threeCtx.procAvatar.visible = false;
        threeCtx.requestRender();
      }
      project.avatarProfile = { name: res.fileName, source: res.format, pose: ui.pose };
      saveProject(project);
      ui.statusMsg = `Loaded custom avatar: ${res.fileName} (${res.metrics?.triangleCount || 0} tris).`;
      renderUiChrome();
    } catch (err) {
      ui.statusMsg = String(err?.message || err);
      renderUiChrome();
    }
  }

  async function loadPresetStlAvatar() {
    try {
      const res = await fetch('/assets/avatars/female-mannequin-reference.stl');
      if (!res.ok) throw new Error('Preset STL mannequin not found.');
      const blob = await res.blob();
      await handleAvatarUpload(new File([blob], 'female-mannequin-reference.stl', { type: 'model/stl' }));
    } catch (err) {
      ui.statusMsg = String(err?.message || err);
      renderUiChrome();
    }
  }

  function rebuild3DGroups() {
    if (!threeCtx) return;
    const { THREE, scene, renderer } = threeCtx;

    // Procedural avatar (hidden if custom avatar loaded)
    if (threeCtx.procAvatar) {
      scene.remove(threeCtx.procAvatar);
      threeCtx.procAvatar = null;
    }
    threeCtx.procAvatar = buildProceduralMannequin(THREE, collider, avatarCfg);
    threeCtx.procAvatar.visible = ui.showAvatar && !threeCtx.customAvatar;
    scene.add(threeCtx.procAvatar);
    if (threeCtx.customAvatar) threeCtx.customAvatar.visible = ui.showAvatar;

    // Garment mesh from sim particles & triangles
    if (threeCtx.garmentMesh) {
      scene.remove(threeCtx.garmentMesh);
      threeCtx.garmentMesh.geometry.dispose();
      threeCtx.garmentMesh.material.map?.dispose();
      threeCtx.garmentMesh.material.dispose();
      threeCtx.garmentMesh = null;
    }
    if (threeCtx.seamLines) {
      scene.remove(threeCtx.seamLines);
      threeCtx.seamLines.geometry.dispose();
      threeCtx.seamLines.material.dispose();
      threeCtx.seamLines = null;
    }

    const n = sim.particles.length;
    const positions = new Float32Array(n * 3);
    const colors = new Float32Array(n * 3);
    const uvs = new Float32Array(n * 2);
    let uvPtr = 0;
    for (const g of sim.grids) {
      for (let i = 0; i < g.uvs.length; i++) uvs[uvPtr++] = g.uvs[i];
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(sim.triangles);

    const preset = FE.FABRIC_PRESETS[project.fabricId] || FE.FABRIC_PRESETS.cotton;
    const tex = createProceduralFabricTexture(
      THREE,
      ui.patternType || preset.patternType,
      project.fabricOverrides.color || preset.defaultColor,
      project.fabricOverrides.patternScale || 2,
      renderer.capabilities.getMaxAnisotropy()
    );

    const mat = new THREE.MeshPhysicalMaterial({
      map: ui.heatMap === 'none' ? tex : null,
      vertexColors: ui.heatMap !== 'none',
      color: 0xffffff,
      roughness: preset.roughness,
      metalness: preset.metalness,
      sheen: preset.sheen || 0.1,
      side: THREE.DoubleSide,
      wireframe: ui.wireframe,
      transparent: (project.fabricOverrides.opacity ?? 1) < 0.99,
      opacity: project.fabricOverrides.opacity ?? 1
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.visible = ui.showGarment;
    threeCtx.garmentMesh = mesh;
    scene.add(mesh);

    // Seam stitch overlay lines
    if (sim.seamConstraints.length) {
      const sPos = new Float32Array(sim.seamConstraints.length * 6);
      const sGeo = new THREE.BufferGeometry();
      sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
      const sMat = new THREE.LineBasicMaterial({ color: 0xef4444 });
      const lines = new THREE.LineSegments(sGeo, sMat);
      lines.visible = ui.showSeams3d && ui.showGarment;
      threeCtx.seamLines = lines;
      scene.add(lines);
    }

    syncMeshFromSim();
    threeCtx.requestRender();
  }

  function syncMeshFromSim() {
    if (!threeCtx?.garmentMesh) return;
    const posAttr = threeCtx.garmentMesh.geometry.attributes.position;
    const colAttr = threeCtx.garmentMesh.geometry.attributes.color;
    const pts = sim.particles;

    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      posAttr.setXYZ(i, p.x, p.y, p.z);
      if (ui.heatMap === 'strain') {
        const t = Math.min(1, (p.strain || 0) / 14);
        colAttr.setXYZ(i, t > 0.4 ? 1 : t * 2.5, t < 0.5 ? 0.85 : (1 - t) * 1.4, Math.max(0.1, 0.9 - t));
      } else if (ui.heatMap === 'clearance') {
        const c = Math.max(0, Math.min(1, (p.clearanceM || 0) / 0.06));
        colAttr.setXYZ(i, 1 - c, 0.25 + c * 0.65, c * 0.9);
      } else {
        colAttr.setXYZ(i, 1, 1, 1);
      }
    }
    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
    threeCtx.garmentMesh.geometry.computeVertexNormals();

    if (threeCtx.seamLines && sim.seamConstraints.length) {
      const sPos = threeCtx.seamLines.geometry.attributes.position;
      for (let i = 0; i < sim.seamConstraints.length; i++) {
        const sm = sim.seamConstraints[i];
        const a = pts[sm.a];
        const b = pts[sm.b];
        sPos.setXYZ(i * 2, a.x, a.y, a.z);
        sPos.setXYZ(i * 2 + 1, b.x, b.y, b.z);
      }
      sPos.needsUpdate = true;
    }
  }

  function setCameraView(preset) {
    if (!threeCtx) return;
    const h = collider.heightM;
    const midY = h * 0.56;
    const d = h * 1.42;
    const views = {
      front: [0, midY + 0.05, d],
      back: [0, midY + 0.05, -d],
      side: [d, midY + 0.05, 0],
      iso: [d * 0.72, midY + 0.25, d * 0.78]
    };
    const v = views[preset] || views.iso;
    threeCtx.camera.position.set(v[0], v[1], v[2]);
    threeCtx.controls.target.set(0, midY, 0);
    threeCtx.controls.update();
    threeCtx.requestRender();
  }

  async function initWebGL(mountEl) {
    if (!mountEl || threeCtx || disposed) return;
    try {
      const { THREE, OrbitControls, RoomEnvironment } = await importThree();
      if (disposed) return;
      isSoftwareGl = detectSoftwareGl();
      const renderer = new THREE.WebGLRenderer({ antialias: !isSoftwareGl, powerPreference: 'high-performance' });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.setSize(mountEl.clientWidth || 640, mountEl.clientHeight || 520);
      mountEl.innerHTML = '';
      mountEl.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0xbac0c8);
      scene.fog = new THREE.Fog(0xbac0c8, 6, 16);

      const pmrem = new THREE.PMREMGenerator(renderer);
      scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      pmrem.dispose();

      // Balanced studio 3-point lighting
      const hemi = new THREE.HemisphereLight(0xeef4ff, 0x7b828e, 0.95);
      scene.add(hemi);
      const key = new THREE.DirectionalLight(0xfff5e8, 1.55);
      key.position.set(2.4, 3.8, 2.8);
      key.castShadow = !isSoftwareGl;
      key.shadow.mapSize.set(1024, 1024);
      key.shadow.camera.left = -1.6; key.shadow.camera.right = 1.6;
      key.shadow.camera.top = 2.4; key.shadow.camera.bottom = -0.4;
      key.shadow.bias = -0.0005;
      scene.add(key);
      const rim = new THREE.DirectionalLight(0xcbe5ff, 0.7);
      rim.position.set(-2.2, 2.0, -2.4);
      scene.add(rim);

      // Studio light floor & perspective grid matching reference screenshot
      const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(14, 14),
        new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.92, metalness: 0.0 })
      );
      floor.rotation.x = -Math.PI / 2;
      floor.receiveShadow = true;
      scene.add(floor);

      const grid = new THREE.GridHelper(6, 30, 0x9ca3af, 0xcbd5e1);
      grid.position.y = 0.002;
      grid.material.polygonOffset = true;
      grid.material.polygonOffsetFactor = -1;
      scene.add(grid);

      const camera = new THREE.PerspectiveCamera(36, (mountEl.clientWidth || 640) / Math.max(1, mountEl.clientHeight || 520), 0.1, 40);
      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.08;
      controls.minDistance = 0.9;
      controls.maxDistance = 6.5;

      let renderBusy = false;
      let renderDirty = false;
      const afterDraw = cb => {
        const gl = renderer.getContext();
        const sync = gl?.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
        if (!sync) { timerId = window.setTimeout(cb, 80); return; }
        gl.flush();
        const poll = () => {
          if (disposed) return;
          const s = gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (s === gl.UNSIGNALED) timerId = window.setTimeout(poll, 5);
          else { gl.deleteSync(sync); timerId = window.setTimeout(cb, 80); }
        };
        timerId = window.setTimeout(poll, 5);
      };

      const requestRender = () => {
        if (disposed) return;
        if (renderBusy) { renderDirty = true; return; }
        renderBusy = true;
        rafId = requestAnimationFrame(() => {
          if (disposed) return;
          renderDirty = false;
          controls.update();
          renderer.render(scene, camera);
          const done = () => {
            renderBusy = false;
            if (renderDirty || ui.simRunning) requestRender();
          };
          if (isSoftwareGl) afterDraw(done); else done();
        });
      };

      controls.addEventListener('change', requestRender);

      const ro = new ResizeObserver(() => {
        if (disposed) return;
        const w = mountEl.clientWidth || 640;
        const h = Math.max(1, mountEl.clientHeight || 520);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        requestRender();
      });
      ro.observe(mountEl);

      threeCtx = { THREE, scene, camera, renderer, controls, ro, requestRender, customAvatar: null, procAvatar: null, garmentMesh: null, seamLines: null };
      ui.webglReady = true;
      rebuild3DGroups();
      setCameraView('front');
      loop();
    } catch (err) {
      ui.webglErr = String(err?.message || err);
      ui.statusMsg = '3D WebGL unavailable: ' + ui.webglErr;
      renderUiChrome();
    }
  }

  let simTickCounter = 0;
  function loop() {
    if (disposed) return;
    if (ui.simRunning && threeCtx) {
      FE.stepClothSimulation(sim, 1 / 60);
      syncMeshFromSim();
      simTickCounter++;
      if (ui.pose === 'walk' && threeCtx.procAvatar) {
        threeCtx.procAvatar.rotation.y = Math.sin(simTickCounter * 0.04) * 0.16;
      } else if (threeCtx.procAvatar) {
        threeCtx.procAvatar.rotation.y = ui.pose === 'side' ? Math.PI / 2 : 0;
      }
      threeCtx.requestRender();
      if (simTickCounter % 15 === 0) updateLiveMetricsBar();
    }
    if (isSoftwareGl) timerId = window.setTimeout(loop, 90);
    else rafId = requestAnimationFrame(loop);
  }

  function updateLiveMetricsBar() {
    const bar = container.querySelector('.vf3-hud-top');
    if (bar) {
      bar.textContent = `Step ${sim.steps} · Strain ${sim.metrics.avgStretchPct}% / ${sim.metrics.maxStretchPct}% · Clear ${sim.metrics.minClearanceCm}cm`;
    }
  }

  function render2DPatternSvg() {
    const panels = project.panels || [];
    if (!panels.length) return '<svg viewBox="0 0 200 150" width="100%" height="100%"><text x="100" y="75" text-anchor="middle" fill="#475569" font-size="11">No pattern panels loaded</text></svg>';
    let maxX = 160, maxY = 120;
    for (const p of panels) {
      maxX = Math.max(maxX, p.layoutX + p.w + 18);
      maxY = Math.max(maxY, p.layoutY + p.h + 18);
    }

    const edgePt = (p, edge) => {
      if (edge === 'top') return { x: p.layoutX + p.w * 0.5, y: p.layoutY };
      if (edge === 'bottom') return { x: p.layoutX + p.w * 0.5, y: p.layoutY + p.h };
      if (edge === 'left') return { x: p.layoutX, y: p.layoutY + p.h * 0.5 };
      return { x: p.layoutX + p.w, y: p.layoutY + p.h * 0.5 };
    };

    const pMap = new Map(panels.map(p => [p.id, p]));
    const seamSvg = (project.seams || []).filter(s => s.active).map(s => {
      const a = pMap.get(s.panelAId);
      const b = pMap.get(s.panelBId);
      if (!a || !b) return '';
      const pa = edgePt(a, s.edgeA);
      const pb = edgePt(b, s.edgeB);
      return `<line x1="${pa.x.toFixed(1)}" y1="${pa.y.toFixed(1)}" x2="${pb.x.toFixed(1)}" y2="${pb.y.toFixed(1)}" stroke="${s.color}" stroke-width="1.2" stroke-dasharray="3,2"/>`;
    }).join('');

    const fillCol = project.fabricOverrides?.color || '#1e40af';
    const panelSvg = panels.map(p => {
      const pts = p.poly.map(pt => `${(p.layoutX + pt.x).toFixed(1)},${(p.layoutY + pt.y).toFixed(1)}`).join(' ');
      const sel = ui.selectedPanelId === p.id;
      return `<g data-vf-panel="${esc(p.id)}" style="cursor:pointer">
        <polygon points="${pts}" fill="${fillCol}" fill-opacity="0.72" stroke="${sel ? '#38bdf8' : '#0f172a'}" stroke-width="${sel ? 2.2 : 1.0}"/>
        <text x="${(p.layoutX + p.w / 2).toFixed(1)}" y="${(p.layoutY + p.h / 2).toFixed(1)}" text-anchor="middle" font-size="4.4" font-weight="700" fill="#fff">${esc(p.name.slice(0, 12))}</text>
      </g>`;
    }).join('');

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${maxX.toFixed(0)} ${maxY.toFixed(0)}" width="100%" height="100%" preserveAspectRatio="xMidYMid meet">${panelSvg}${seamSvg}</svg>`;
  }

  function renderRightBody() {
    const fitReport = FE.computeClothFitAnalysis(sim, collider, project.panels);

    if (ui.rightTab === 'seams') {
      return `
        <div class="vf3-card">
          <h4>Seam Relationships (${project.seams.length})</h4>
          ${project.seams.map(s => `
            <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #262e38;padding:4px 0;font-size:10.5px">
              <label style="display:flex;align-items:center;gap:5px"><input type="checkbox" data-vf-seam="${esc(s.id)}" ${s.active ? 'checked' : ''}><span style="width:8px;height:8px;border-radius:50%;background:${s.color}"></span>${esc(s.label)}</label>
            </div>
          `).join('') || '<div style="color:#94a3b8;font-size:10.5px">No seams defined yet.</div>'}
        </div>
        <div class="vf3-card">
          <h4>2D Pattern Panels (${project.panels.length})</h4>
          ${project.panels.map(p => `<div style="display:flex;justify-content:space-between;font-size:10.5px;border-bottom:1px solid #262e38;padding:3px 0"><span><b>${esc(p.name)}</b></span><span style="color:#94a3b8">${p.w}×${p.h}</span></div>`).join('')}
        </div>
      `;
    }

    if (ui.rightTab === 'fabric') {
      const f = FE.FABRIC_PRESETS[project.fabricId] || FE.FABRIC_PRESETS.cotton;
      return `
        <div class="vf3-card">
          <h4>Material &amp; Texture</h4>
          <div class="vf3-field"><label>Fabric Preset</label>
            <select id="vf3FabSel">${Object.values(FE.FABRIC_PRESETS).map(pr => `<option value="${pr.id}" ${pr.id === project.fabricId ? 'selected' : ''}>${esc(pr.name)}</option>`).join('')}</select>
          </div>
          <div class="vf3-row2">
            <div class="vf3-field"><label>Color</label><input type="color" id="vf3ColorInp" value="${esc(project.fabricOverrides.color || f.defaultColor)}"></div>
            <div class="vf3-field"><label>Pattern</label><select id="vf3PatType">${['solid', 'twill', 'knit', 'stripe', 'plaid', 'satin'].map(pt => `<option value="${pt}" ${ui.patternType === pt ? 'selected' : ''}>${pt}</option>`).join('')}</select></div>
          </div>
          <div class="vf3-row2">
            <div class="vf3-field"><label>Tex Scale</label><input type="number" min="1" max="8" step="0.5" id="vf3ScaleInp" value="${project.fabricOverrides.patternScale || 2}"></div>
            <div class="vf3-field"><label>Opacity</label><input type="number" min="0.2" max="1" step="0.05" id="vf3OpacityInp" value="${project.fabricOverrides.opacity ?? 1}"></div>
          </div>
          <div class="vf3-field"><label>Simulation Quality</label>
            <select id="vf3QualSel">${Object.values(FE.SIM_QUALITIES).map(q => `<option value="${q.id}" ${q.id === project.quality ? 'selected' : ''}>${q.label}</option>`).join('')}</select>
          </div>
          <div style="font-size:9.5px;color:#94a3b8;margin-top:4px">${esc(f.note)}<br>GSM: ${f.densityGsm} · Thickness: ${f.thicknessMm}mm · Bend: ${f.bendStiffness}</div>
        </div>
      `;
    }

    if (ui.rightTab === 'fit') {
      const badgeCls = s => s === 'clearance' ? 'ok' : (s === 'collision' ? 'err' : 'warn');
      return `
        <div class="vf3-card">
          <h4>Fit Analysis <span class="vf3-pill ${badgeCls(fitReport.overall)}" style="float:right">${esc(fitReport.overall.toUpperCase())}</span></h4>
          <div class="vf3-kpi-grid" style="margin-bottom:6px">
            <div class="vf3-kpi"><small>Avg Strain</small><strong>${fitReport.metrics.avgStretchPct}%</strong></div>
            <div class="vf3-kpi"><small>Min Clear</small><strong>${fitReport.metrics.minClearanceCm} cm</strong></div>
          </div>
          ${fitReport.rows.map(r => `
            <div style="border-bottom:1px solid #262e38;padding:4px 0;font-size:10.5px">
              <div style="display:flex;justify-content:space-between"><b>${esc(r.zone)}</b><span class="vf3-pill ${badgeCls(r.status)}">${esc(r.status)}</span></div>
              <div style="color:#94a3b8;font-size:9.5px">Body: ${r.bodyCm} cm · Garment: ${r.garmentCm} cm · Ease: ${r.easeCm >= 0 ? '+' : ''}${r.easeCm} cm</div>
            </div>
          `).join('')}
          <div style="font-size:9.5px;color:#94a3b8;margin-top:6px">${esc(fitReport.disclaimer)}</div>
        </div>
        <div class="vf3-card">
          <h4>Avatar Measurements (cm)</h4>
          <div class="vf3-row2">
            ${['height', 'chest', 'bust', 'waist', 'hip', 'shoulderWidth', 'sleeveLength', 'neck'].map(k =>
              `<div class="vf3-field"><label>${esc(k)}</label><input type="number" step="0.5" data-vf-meas="${k}" value="${project.measurements[k] ?? ''}"></div>`
            ).join('')}
          </div>
          <button type="button" class="vf3-btn primary" style="width:100%;margin-top:4px" data-vf-act="rebuild">Apply &amp; Re-simulate</button>
        </div>
      `;
    }

    if (ui.rightTab === 'vars') {
      return `
        <div class="vf3-card">
          <h4>Design Variations</h4>
          <div class="vf3-field"><label>Sleeve Type</label>
            <select data-vf-var="sleeveType">${['long', 'three-quarter', 'short'].map(v => `<option value="${v}" ${project.variations.sleeveType === v ? 'selected' : ''}>${v}</option>`).join('')}</select>
          </div>
          <div class="vf3-field"><label>Collar Type</label>
            <select data-vf-var="collarType">${['band', 'spread', 'none'].map(v => `<option value="${v}" ${project.variations.collarType === v ? 'selected' : ''}>${v}</option>`).join('')}</select>
          </div>
          <button type="button" class="vf3-btn primary" style="width:100%;margin-top:4px" data-vf-act="saveRev">Save Revision Snapshot</button>
        </div>
        <div class="vf3-card">
          <h4>Revision History (${(project.revisions || []).length})</h4>
          ${(project.revisions || []).map(rv => `<div style="font-size:10px;border-bottom:1px solid #262e38;padding:3px 0"><b>${esc(rv.label)}</b><br><span style="color:#94a3b8">${esc(rv.at)} · ${rv.panelCount} panels</span></div>`).join('') || '<div style="color:#94a3b8;font-size:10px">No snapshots saved yet.</div>'}
        </div>
      `;
    }

    if (ui.rightTab === 'ai') {
      const det = FE.analyzeFittingDeterministic(project, fitReport);
      return `
        <div class="vf3-card">
          <h4>Virtual Fitting Assistant</h4>
          <div style="font-size:10.5px;color:#cbd5e1;line-height:1.45;margin-bottom:6px">${esc(ui.aiText || det.summary)}</div>
          <button type="button" class="vf3-btn primary" style="width:100%" data-vf-act="askAi">Analyze Fit &amp; Fabric</button>
          <ul style="margin:7px 0 0;padding-left:15px;font-size:10px;color:#cbd5e1">${det.findings.map(f => `<li style="margin-bottom:3px">${esc(f)}</li>`).join('')}</ul>
        </div>
      `;
    }

    // photo tab
    return `
      <div class="vf3-card">
        <h4>Photo-Assisted Try-On (2D)</h4>
        <div style="font-size:9.5px;color:#fde68a;background:#451a03;border:1px solid #92400e;padding:5px;border-radius:3px;margin-bottom:6px">
          This is a 2D image-assisted overlay processed locally in your browser — separate from 3D physical cloth simulation. Uploaded photos never leave your device.
        </div>
        <label style="display:flex;align-items:flex-start;gap:5px;font-size:10px;margin-bottom:6px">
          <input type="checkbox" id="vf3ConsentChk" ${ui.photoConsent ? 'checked' : ''}>
          <span>I consent to local browser preview of this image and understand I can delete it immediately.</span>
        </label>
        <div style="display:flex;gap:5px;margin-bottom:6px">
          <button type="button" class="vf3-btn primary" style="flex:1" data-vf-act="pickPhoto" ${ui.photoConsent ? '' : 'disabled'}>Upload Photo</button>
          <button type="button" class="vf3-btn danger" data-vf-act="clearPhoto" ${ui.photoDataUrl ? '' : 'disabled'}>Delete</button>
        </div>
        ${ui.photoDataUrl && isSafeImageDataUrl(ui.photoDataUrl) ? `
          <div style="position:relative">
            <div style="position:relative;border-radius:3px;overflow:hidden;border:1px solid #334155;background:#0f172a">
              <img src="${esc(ui.photoDataUrl)}" class="vf3-photo-preview" style="display:block;border:0" alt="Local try-on preview">
              ${ui.photoBeforeAfter ? `<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:none;opacity:.52">${render2DPatternSvg()}</div>` : ''}
            </div>
            <label style="display:flex;align-items:center;gap:5px;font-size:10px;margin-top:4px"><input type="checkbox" id="vf3BeforeAfterChk" ${ui.photoBeforeAfter ? 'checked' : ''}> Show garment silhouette overlay</label>
          </div>
        ` : '<div style="font-size:10px;color:#94a3b8">No photo loaded.</div>'}
      </div>
    `;
  }

  function renderUiChrome() {
    const rightBody = container.querySelector('#vf3RightBody');
    if (rightBody) rightBody.innerHTML = renderRightBody();
    const p2d = container.querySelector('#vf3Pane2D');
    if (p2d) p2d.innerHTML = render2DPatternSvg();
    const simBtn = container.querySelector('#vf3SimBtn');
    if (simBtn) {
      simBtn.classList.toggle('running', ui.simRunning);
      simBtn.textContent = ui.simRunning ? '⏸ PAUSE SIM' : '▶ SIMULATION';
    }
    const status = container.querySelector('#vf3StatusBar');
    if (status) {
      status.innerHTML = `<span><b>${esc(ui.statusMsg)}</b></span><span>Avatar: <b>${esc(project.avatarProfile.name)}</b></span><span>Panels: <b>${project.panels.length}</b></span><span>Seams: <b>${project.seams.length}</b></span><span>Particles: <b>${sim.particles.length}</b></span>`;
    }
    updateLiveMetricsBar();
  }

  // Initial full skeleton (mounted once so WebGL canvas is never destroyed by panel updates!)
  container.innerHTML = `
    <div class="vf3-root">
      <div class="vf3-menubar">
        <span class="vf3-brand">Virtual Fitting 3000</span>
        <button type="button" class="vf3-mbtn" data-vf-act="syncCad">Sync 2D CAD</button>
        <button type="button" class="vf3-mbtn" data-vf-act="pickPattern">Import DXF/SVG</button>
        <button type="button" class="vf3-mbtn" data-vf-act="pickAvatar">Load Avatar</button>
        <button type="button" class="vf3-mbtn" data-vf-act="saveJson">Save Project</button>
        <button type="button" class="vf3-mbtn" data-vf-act="toggleLeft">Library</button>
        <button type="button" class="vf3-mbtn" data-vf-act="toggleRight">Inspector</button>
        <button type="button" class="vf3-mbtn" data-vf-act="toggleFull">Fullscreen</button>
        <div style="flex:1"></div>
        <button type="button" class="vf3-sim-btn" id="vf3SimBtn" data-vf-act="toggleSim">▶ SIMULATION</button>
      </div>

      <div class="vf3-body">
        <aside class="vf3-side" id="vf3LeftSide">
          <div class="vf3-side-head"><span>Library</span></div>
          <div class="vf3-scroll">
            <div class="vf3-card">
              <h4>Starter Garments</h4>
              <button type="button" class="vf3-lib-item" data-vf-tpl="shirt">Shirt / Blouse Block</button>
              <button type="button" class="vf3-lib-item" data-vf-tpl="dress">A-Line Dress Block</button>
              <button type="button" class="vf3-lib-item" data-vf-tpl="trousers">Trousers Block</button>
            </div>
            <div class="vf3-card">
              <h4>3D Avatar Assets</h4>
              <button type="button" class="vf3-lib-item" data-vf-act="useRealAvatar">Sync Real Avatar 3D</button>
              <button type="button" class="vf3-lib-item" data-vf-act="useProcAvatar">Procedural Dress Form</button>
              <button type="button" class="vf3-lib-item" data-vf-act="loadPresetStl">Preset STL Mannequin</button>
              <button type="button" class="vf3-lib-item" data-vf-act="pickAvatar">Upload GLB / GLTF / OBJ / STL</button>
            </div>
            <div class="vf3-card">
              <h4>Quick Fabric Presets</h4>
              ${Object.values(FE.FABRIC_PRESETS).map(pr => `<button type="button" class="vf3-lib-item" data-vf-fab="${pr.id}"><span>${esc(pr.name)}</span><span style="width:12px;height:12px;border-radius:2px;background:${pr.defaultColor};border:1px solid #fff5"></span></button>`).join('')}
            </div>
          </div>
        </aside>

        <div class="vf3-split">
          <div class="vf3-pane3d">
            <div class="vf3-canvas-mount" id="vf3CanvasMount"></div>
            <div class="vf3-vtools">
              <button type="button" class="vf3-btn" data-vf-cam="front">Front</button>
              <button type="button" class="vf3-btn" data-vf-cam="back">Back</button>
              <button type="button" class="vf3-btn" data-vf-cam="side">Side</button>
              <button type="button" class="vf3-btn" data-vf-cam="iso">360°</button>
              <button type="button" class="vf3-btn" data-vf-act="toggleWire">Wire</button>
              <button type="button" class="vf3-btn" data-vf-act="cycleHeat">Heat</button>
              <button type="button" class="vf3-btn" data-vf-act="toggleAvatar">Avatar</button>
              <button type="button" class="vf3-btn" data-vf-act="toggleGarment">Cloth</button>
              <button type="button" class="vf3-btn" data-vf-act="cyclePose">Pose</button>
              <button type="button" class="vf3-btn" data-vf-act="rebuild">Reset</button>
            </div>
            <div class="vf3-hud-top">Step 0 · Ready</div>
          </div>

          <div class="vf3-pane2d">
            <div class="vf3-pane2d-head">
              <span><b>2D Pattern Window</b></span>
              <span style="display:flex;gap:4px">
                <button type="button" class="vf3-btn" style="padding:2px 6px;font-size:10px" data-vf-act="syncMarker">Sync Marker</button>
                <button type="button" class="vf3-btn" style="padding:2px 6px;font-size:10px" data-vf-act="syncCad">Sync CAD</button>
              </span>
            </div>
            <div class="vf3-pane2d-stage" id="vf3Pane2D"></div>
          </div>
        </div>

        <aside class="vf3-side right" id="vf3RightSide">
          <div class="vf3-tabs" id="vf3RightTabs">
            ${[['fit', 'Fit'], ['seams', 'Seams'], ['fabric', 'Fabric'], ['vars', 'Vars'], ['ai', 'Asst'], ['photo', 'Photo']].map(([k, l]) =>
              `<button type="button" class="${ui.rightTab === k ? 'on' : ''}" data-vf-rtab="${k}">${l}</button>`
            ).join('')}
          </div>
          <div class="vf3-scroll" id="vf3RightBody"></div>
        </aside>
      </div>

      <div class="vf3-status" id="vf3StatusBar"></div>
      <input type="file" id="vf3PatInput" accept=".dxf,.svg,.json" hidden>
      <input type="file" id="vf3AvInput" accept=".glb,.gltf,.obj,.stl,.mod" hidden>
      <input type="file" id="vf3PhotoInput" accept="image/png,image/jpeg,image/webp" hidden>
    </div>
  `;

  const onClick = e => {
    const camBtn = e.target.closest('[data-vf-cam]');
    if (camBtn) return setCameraView(camBtn.dataset.vfCam);

    const rtab = e.target.closest('[data-vf-rtab]');
    if (rtab) {
      ui.rightTab = rtab.dataset.vfRtab;
      container.querySelectorAll('[data-vf-rtab]').forEach(b => b.classList.toggle('on', b.dataset.vfRtab === ui.rightTab));
      renderUiChrome();
      return;
    }

    const tpl = e.target.closest('[data-vf-tpl]');
    if (tpl) {
      project.panels = FE.createStarterGarmentPanels(tpl.dataset.vfTpl, project.measurements);
      project.seams = FE.detectDefaultSeams(project.panels);
      FE.recordRevision(project, `Starter ${tpl.dataset.vfTpl}`);
      buildSimulation();
      ui.statusMsg = `Loaded starter ${tpl.dataset.vfTpl} panels.`;
      renderUiChrome();
      return;
    }

    const fabBtn = e.target.closest('[data-vf-fab]');
    if (fabBtn) {
      const id = fabBtn.dataset.vfFab;
      project.fabricId = id;
      project.fabricOverrides.color = FE.FABRIC_PRESETS[id]?.defaultColor || '#2563eb';
      ui.patternType = FE.FABRIC_PRESETS[id]?.patternType || 'solid';
      buildSimulation();
      ui.statusMsg = `Applied ${FE.FABRIC_PRESETS[id]?.name || id} preset.`;
      renderUiChrome();
      return;
    }

    const panelG = e.target.closest('[data-vf-panel]');
    if (panelG) {
      ui.selectedPanelId = panelG.dataset.vfPanel;
      renderUiChrome();
      return;
    }

    const actBtn = e.target.closest('[data-vf-act]');
    if (!actBtn) return;
    const act = actBtn.dataset.vfAct;
    if (act === 'toggleSim') { ui.simRunning = !ui.simRunning; renderUiChrome(); }
    else if (act === 'toggleLeft') { ui.leftOpen = !ui.leftOpen; container.querySelector('#vf3LeftSide')?.classList.toggle('collapsed', !ui.leftOpen); }
    else if (act === 'toggleRight') { ui.rightOpen = !ui.rightOpen; container.querySelector('#vf3RightSide')?.classList.toggle('collapsed', !ui.rightOpen); }
    else if (act === 'toggleFull') { ui.fullscreen = !ui.fullscreen; container.querySelector('.vf3-root')?.classList.toggle('full', ui.fullscreen); }
    else if (act === 'toggleWire') { ui.wireframe = !ui.wireframe; rebuild3DGroups(); }
    else if (act === 'toggleAvatar') { ui.showAvatar = !ui.showAvatar; if (threeCtx?.procAvatar) threeCtx.procAvatar.visible = ui.showAvatar && !threeCtx.customAvatar; if (threeCtx?.customAvatar) threeCtx.customAvatar.visible = ui.showAvatar; threeCtx?.requestRender(); }
    else if (act === 'toggleGarment') { ui.showGarment = !ui.showGarment; if (threeCtx?.garmentMesh) threeCtx.garmentMesh.visible = ui.showGarment; if (threeCtx?.seamLines) threeCtx.seamLines.visible = ui.showGarment && ui.showSeams3d; threeCtx?.requestRender(); }
    else if (act === 'cycleHeat') { const order = ['none', 'strain', 'clearance']; ui.heatMap = order[(order.indexOf(ui.heatMap) + 1) % order.length]; ui.statusMsg = `Heatmap: ${ui.heatMap}`; rebuild3DGroups(); renderUiChrome(); }
    else if (act === 'cyclePose') { const order = ['standing', 'side', 'walk']; ui.pose = order[(order.indexOf(ui.pose) + 1) % order.length]; if (threeCtx?.procAvatar) threeCtx.procAvatar.rotation.y = ui.pose === 'side' ? Math.PI / 2 : 0; ui.statusMsg = `Pose: ${ui.pose}`; threeCtx?.requestRender(); renderUiChrome(); }
    else if (act === 'rebuild') { buildSimulation(); ui.statusMsg = 'Simulation reset.'; renderUiChrome(); }
    else if (act === 'syncCad') syncPatternsFromHostCad();
    else if (act === 'syncMarker') syncPatternsFromMarkerStudio();
    else if (act === 'pickPattern') container.querySelector('#vf3PatInput')?.click();
    else if (act === 'pickAvatar') container.querySelector('#vf3AvInput')?.click();
    else if (act === 'loadPresetStl') loadPresetStlAvatar();
    else if (act === 'useRealAvatar') {
      avatarCfg = typeof host.getRealAvatarConfig === 'function' ? host.getRealAvatarConfig() : null;
      if (threeCtx?.customAvatar) { threeCtx.scene.remove(threeCtx.customAvatar); threeCtx.customAvatar = null; }
      project.avatarProfile = { name: avatarCfg ? 'Real Avatar 3D Look' : 'Standard Dress Form', source: avatarCfg ? 'real-avatar-3d' : 'procedural', pose: ui.pose };
      syncMeasurementsFromHost(true);
      rebuild3DGroups();
      ui.statusMsg = avatarCfg ? 'Synced look & measurements from Real Avatar 3D.' : 'Applied active measurements to dress form.';
      renderUiChrome();
    }
    else if (act === 'useProcAvatar') {
      avatarCfg = null;
      if (threeCtx?.customAvatar) { threeCtx.scene.remove(threeCtx.customAvatar); threeCtx.customAvatar = null; }
      rebuild3DGroups();
      project.avatarProfile = { name: 'Standard Dress Form', source: 'procedural', pose: ui.pose };
      saveProject(project);
      ui.statusMsg = 'Switched to procedural dress form.';
      renderUiChrome();
    }
    else if (act === 'saveRev') {
      FE.recordRevision(project, `Snapshot ${(project.revisions?.length || 0) + 1}`);
      saveProject(project);
      renderUiChrome();
    }
    else if (act === 'saveJson') {
      const body = JSON.stringify(project, null, 2);
      const fn = `${(project.name || 'fitting').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.vfit.json`;
      const runSave = () => {
        if (typeof host.download === 'function') host.download(body, fn, 'application/json');
        else localDownload(body, fn, 'application/json');
        ui.statusMsg = `Saved ${fn}.`;
        renderUiChrome();
      };
      if (typeof host.guardSaveExport === 'function') {
        host.guardSaveExport('json', fn, () => new Blob([body]).size, runSave);
      } else {
        ui.statusMsg = 'Payment confirmation via DANA is required before saving files.';
        renderUiChrome();
      }
    }
    else if (act === 'pickPhoto') container.querySelector('#vf3PhotoInput')?.click();
    else if (act === 'clearPhoto') { ui.photoDataUrl = ''; renderUiChrome(); }
    else if (act === 'askAi') {
      const fit = FE.computeClothFitAnalysis(sim, collider, project.panels);
      ui.aiText = FE.analyzeFittingDeterministic(project, fit).summary;
      renderUiChrome();
      fetch('/api/ai/design-assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: `Explain this garment fitting report and suggest pattern adjustments: ${ui.aiText}`, mode: 'analysis', language: host.lang || 'en' })
      }).then(r => r.ok ? r.json() : null).then(d => {
        if (d?.reply || d?.text) { ui.aiText = String(d.reply || d.text); renderUiChrome(); }
      }).catch(() => {});
    }
  };

  const onChange = e => {
    const t = e.target;
    if (t.id === 'vf3PatInput') { if (t.files?.[0]) handlePatternImport(t.files[0]); t.value = ''; }
    else if (t.id === 'vf3AvInput') { if (t.files?.[0]) handleAvatarUpload(t.files[0]); t.value = ''; }
    else if (t.id === 'vf3PhotoInput') {
      const f = t.files?.[0];
      if (f && ui.photoConsent && /^image\/(png|jpeg|webp)$/i.test(f.type)) {
        if (f.size > MAX_FILE_BYTES) {
          ui.statusMsg = 'Photo too large (max 10 MB).';
          renderUiChrome();
        } else {
          const rd = new FileReader();
          rd.onload = () => {
            const url = String(rd.result || '');
            if (isSafeImageDataUrl(url)) {
              ui.photoDataUrl = url;
              ui.statusMsg = 'Loaded local preview photo.';
            } else {
              ui.statusMsg = 'Unsupported image format.';
            }
            renderUiChrome();
          };
          rd.readAsDataURL(f);
        }
      }
      t.value = '';
    }
    else if (t.id === 'vf3FabSel') { project.fabricId = t.value; ui.patternType = FE.FABRIC_PRESETS[t.value]?.patternType || 'solid'; buildSimulation(); }
    else if (t.id === 'vf3ColorInp') { project.fabricOverrides.color = t.value; rebuild3DGroups(); saveProject(project); }
    else if (t.id === 'vf3PatType') { ui.patternType = t.value; rebuild3DGroups(); }
    else if (t.id === 'vf3ScaleInp') { project.fabricOverrides.patternScale = Number(t.value) || 2; rebuild3DGroups(); saveProject(project); }
    else if (t.id === 'vf3OpacityInp') { project.fabricOverrides.opacity = Number(t.value) || 1; rebuild3DGroups(); saveProject(project); }
    else if (t.id === 'vf3QualSel') { project.quality = t.value; buildSimulation(); }
    else if (t.id === 'vf3ConsentChk') { ui.photoConsent = t.checked; if (!t.checked) ui.photoDataUrl = ''; renderUiChrome(); }
    else if (t.id === 'vf3BeforeAfterChk') { ui.photoBeforeAfter = t.checked; renderUiChrome(); }
    else if (t.dataset.vfSeam) {
      const s = project.seams.find(x => x.id === t.dataset.vfSeam);
      if (s) { s.active = t.checked; buildSimulation(); }
    }
    else if (t.dataset.vfMeas) {
      project.measurements[t.dataset.vfMeas] = Number(t.value) || 0;
      saveProject(project);
    }
    else if (t.dataset.vfVar) {
      project.variations[t.dataset.vfVar] = t.value;
      saveProject(project);
    }
  };

  container.addEventListener('click', onClick);
  container.addEventListener('change', onChange);

  if (Array.isArray(host.pendingPatterns) && host.pendingPatterns.length) {
    syncPatternsFromMarkerStudio(host.pendingPatterns);
  }
  syncMeasurementsFromHost(true);
  renderUiChrome();
  initWebGL(container.querySelector('#vf3CanvasMount'));

  return {
    destroy() {
      disposed = true;
      cancelAnimationFrame(rafId);
      clearTimeout(timerId);
      container.removeEventListener('click', onClick);
      container.removeEventListener('change', onChange);
      if (threeCtx) {
        threeCtx.ro.disconnect();
        threeCtx.controls.dispose();
        threeCtx.renderer.dispose();
        threeCtx = null;
      }
    }
  };
}
