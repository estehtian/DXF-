// Real Avatar 3D Engine 3000 Interactive Studio Workspace
// Local-only multi-view silhouette reconstruction, sculpted rigged SkinnedMesh,
// PBR skin/eyes/hair, interactive FK posing, measurement provenance, and GLB/GLTF/OBJ/USDZ export.

import * as RAE from './real-avatar-engine.js';

const STORAGE_KEY = 'aguscad:realavatar3000:v1';
const MAX_PHOTO_BYTES = 10 * 1024 * 1024;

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

function injectStyles() {
  if (document.getElementById('ra3-styles')) return;
  const st = document.createElement('style');
  st.id = 'ra3-styles';
  st.textContent = `
.ra3-root{display:flex;flex-direction:column;height:calc(100vh - 185px);min-height:620px;background:#161a20;color:#e5e9f0;border:1px solid #303843;border-radius:8px;overflow:hidden;font:12px/1.35 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif}
.ra3-root.full{position:fixed;inset:0;z-index:920;height:100vh;border-radius:0;border:0}
.ra3-top{display:flex;align-items:center;gap:6px;background:#0f1318;border-bottom:1px solid #2b323c;padding:4px 10px;height:32px;flex-shrink:0}
.ra3-brand{font-weight:700;font-size:11.5px;color:#38bdf8;margin-right:8px}
.ra3-btn{display:inline-flex;align-items:center;justify-content:center;gap:4px;background:#242b35;border:1px solid #3d4756;color:#e5e9f0;font-size:11px;padding:3px 8px;border-radius:3px;cursor:pointer;white-space:nowrap}
.ra3-btn:hover:not(:disabled){background:#323c4a;border-color:#64748b}
.ra3-btn.primary{background:#0369a1;border-color:#38bdf8;color:#fff;font-weight:600}
.ra3-btn.on{background:#0284c7;border-color:#38bdf8;color:#fff}
.ra3-btn.danger{background:#7f1d1d;border-color:#ef4444;color:#fecaca}
.ra3-btn:disabled{opacity:.42;cursor:not-allowed}
.ra3-body{display:grid;grid-template-columns:245px 1fr 270px;flex:1;min-height:0;overflow:hidden}
.ra3-side{background:#181c22;border-right:1px solid #2b323c;display:flex;flex-direction:column;min-height:0}
.ra3-side.right{border-right:0;border-left:1px solid #2b323c}
.ra3-tabs{display:flex;background:#11151a;border-bottom:1px solid #2b323c;flex-shrink:0}
.ra3-tabs button{flex:1;background:transparent;border:0;border-bottom:2px solid transparent;color:#94a3b8;font-size:10.5px;font-weight:600;padding:6px 2px;cursor:pointer}
.ra3-tabs button.on{color:#38bdf8;border-bottom-color:#38bdf8;background:#1b222c}
.ra3-scroll{flex:1;overflow-y:auto;padding:8px;display:flex;flex-direction:column;gap:8px}
.ra3-card{background:#11151a;border:1px solid #2a313c;border-radius:4px;padding:7px}
.ra3-card h4{margin:0 0 5px;font-size:10.5px;color:#7dd3fc;text-transform:uppercase;letter-spacing:.03em}
.ra3-center{position:relative;background:#b0b7c1;min-width:0;min-height:0;overflow:hidden}
.ra3-canvas{position:absolute;inset:0}
.ra3-vtools{position:absolute;top:8px;left:8px;z-index:10;display:flex;flex-direction:column;gap:3px}
.ra3-vtools .ra3-btn{background:#181d24;border-color:#3d4756;font-size:10px;padding:3px 6px}
.ra3-vtools .ra3-btn.on{background:#0284c7;border-color:#38bdf8}
.ra3-slot-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:4px}
.ra3-slot{border:1px dashed #475569;border-radius:4px;padding:4px;text-align:center;font-size:9.5px;background:#0f172a;cursor:pointer;min-height:66px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px}
.ra3-slot img{max-width:100%;max-height:48px;object-fit:contain;border-radius:2px}
.ra3-field{display:flex;flex-direction:column;gap:2px;margin-bottom:5px}
.ra3-field label{font-size:10px;color:#94a3b8;font-weight:600;display:flex;justify-content:space-between}
.ra3-field input,.ra3-field select{background:#0f172a;border:1px solid #334155;color:#f1f5f9;font-size:11px;padding:3px 5px;border-radius:3px}
.ra3-pill{display:inline-block;padding:1px 5px;border-radius:3px;font-size:9px;font-weight:700}
.ra3-pill.ok{background:#14532d;color:#86efac}
.ra3-pill.warn{background:#78350f;color:#fde68a}
.ra3-pill.info{background:#1e3a5f;color:#93c5fd}
.ra3-pill.err{background:#7f1d1d;color:#fca5a5}
.ra3-status{display:flex;flex-wrap:wrap;gap:12px;background:#0f1318;border-top:1px solid #2b323c;padding:4px 10px;font-size:10.5px;font-family:ui-monospace,Consolas,monospace;color:#cbd5e1;flex-shrink:0}
.ra3-status b{color:#fff}
@media(max-width:960px){.ra3-body{grid-template-columns:1fr;grid-template-rows:auto 360px auto;overflow-y:auto}.ra3-side,.ra3-side.right{border:0;border-bottom:1px solid #2b323c}}
`;
  document.head.appendChild(st);
}

async function loadThreeWithExporters() {
  const tryMod = async (bare, fb) => {
    for (const s of [bare, fb]) { try { return await import(s); } catch {} }
    throw new Error('Failed to load ' + bare);
  };
  const [THREE, orbit, env, gltfExp, objExp, usdzExp] = await Promise.all([
    tryMod('three', '/vendor/three/build/three.module.js'),
    tryMod('three/addons/controls/OrbitControls.js', '/vendor/three/examples/jsm/controls/OrbitControls.js'),
    tryMod('three/addons/environments/RoomEnvironment.js', '/vendor/three/examples/jsm/environments/RoomEnvironment.js'),
    tryMod('three/addons/exporters/GLTFExporter.js', '/vendor/three/examples/jsm/exporters/GLTFExporter.js'),
    tryMod('three/addons/exporters/OBJExporter.js', '/vendor/three/examples/jsm/exporters/OBJExporter.js'),
    tryMod('three/addons/exporters/USDZExporter.js', '/vendor/three/examples/jsm/exporters/USDZExporter.js').catch(() => null)
  ]);
  return {
    THREE,
    OrbitControls: orbit.OrbitControls,
    RoomEnvironment: env.RoomEnvironment,
    GLTFExporter: gltfExp.GLTFExporter,
    OBJExporter: objExp.OBJExporter,
    USDZExporter: usdzExp?.USDZExporter || null
  };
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
  } catch { return true; }
}

/**
 * Local-only canvas background segmentation (corner color distance) -> binary mask
 * + average skin-tone sample near face/neck zone. Never uploads image anywhere.
 */
function extractSilhouetteMaskFromImage(img) {
  const maxDim = 220;
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height, 1));
  const w = Math.max(40, Math.round(img.width * scale));
  const h = Math.max(40, Math.round(img.height * scale));
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0, w, h);
  const px = ctx.getImageData(0, 0, w, h).data;

  // Estimate background color from 4 corners
  const sample = (x, y) => {
    const i = (y * w + x) * 4;
    return [px[i], px[i + 1], px[i + 2]];
  };
  const corners = [sample(2, 2), sample(w - 3, 2), sample(2, h - 3), sample(w - 3, h - 3)];
  const bg = [0, 1, 2].map(k => corners.reduce((s, col) => s + col[k], 0) / 4);

  const mask = new Uint8Array(w * h);
  let fgCount = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const d = Math.hypot(px[i] - bg[0], px[i + 1] - bg[1], px[i + 2] - bg[2]);
      if (d > 34) { mask[y * w + x] = 1; fgCount++; }
    }
  }

  // Average skin-like warm center pixels in upper-mid band if present
  let sr = 0, sg = 0, sb = 0, sc = 0;
  for (let y = Math.round(h * 0.08); y < Math.round(h * 0.22); y++) {
    for (let x = Math.round(w * 0.42); x < Math.round(w * 0.58); x++) {
      if (!mask[y * w + x]) continue;
      const i = (y * w + x) * 4;
      const r = px[i], g = px[i + 1], b = px[i + 2];
      if (r > 95 && g > 55 && r > g && r > b) {
        sr += r; sg += g; sb += b; sc++;
      }
    }
  }
  const skinHex = sc > 20
    ? '#' + [sr / sc, sg / sc, sb / sc].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')
    : null;

  return { width: w, height: h, data: mask, coverage: fgCount / (w * h), skinHex };
}

function createSkinPbrTexture(THREE, baseHex, maxAniso) {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex || '#d7b297';
  ctx.fillRect(0, 0, size, size);
  // Subtle natural skin micro-grain + subsurface warmth variation
  for (let i = 0; i < 2400; i++) {
    const x = (i * 97) % size;
    const y = (i * 173) % size;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,220,200,0.035)' : (i % 3 === 1 ? 'rgba(120,65,45,0.03)' : 'rgba(255,255,255,0.025)');
    ctx.fillRect(x, y, 2, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.anisotropy = Math.min(8, maxAniso || 1);
  return tex;
}

export function mountRealAvatar3D(container, host = {}) {
  injectStyles();

  const saved = (() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? safeJsonParse(raw) : null;
    } catch { return null; }
  })();

  const hostMeas = typeof host.getMeasurements === 'function' ? host.getMeasurements() : null;
  const initManual = (saved?.manual && Object.keys(saved.manual).length)
    ? saved.manual
    : (hostMeas && typeof hostMeas === 'object' ? { ...hostMeas } : {});

  const state = {
    consent: false,
    photos: { front: null, side: null, back: null }, // { url, mask }
    heightCm: Number(saved?.heightCm) || Number(hostMeas?.height) || 170,
    manual: initManual,
    radialSegments: 32,
    skinColor: saved?.skinColor || '#d7b297',
    hairStyle: saved?.hairStyle || 'bun', // none | short | bun
    hairColor: saved?.hairColor || '#2f2219',
    eyeColor: saved?.eyeColor || '#3b2e26',
    roughness: 0.54,
    wireframe: false,
    showSkeleton: false,
    ortho: false,
    lightMode: 'studio',
    rightTab: 'measure', // measure | rig | texture | export
    pose: 'apose',
    fk: { headYaw: 0, spineBend: 0, armRaise: 0, elbowBend: 0, legSwing: 0 },
    fullscreen: false,
    status: 'Ready (local parametric & multi-view reconstruction)',
    viewMode: 'parametric-default',
    warnings: []
  };

  let recon = RAE.reconstructMeasurementsFromSilhouettes({ heightCm: state.heightCm, manual: state.manual });
  let meshData = RAE.buildSculptedHumanGeometryData(recon.values, { radialSegments: state.radialSegments });
  let validation = RAE.validateAvatarAsset(meshData);
  let threeCtx = null;
  let disposed = false;
  let rafId = 0;

  function getAvatarCfg() {
    return {
      heightCm: state.heightCm,
      skinColor: state.skinColor,
      hairStyle: state.hairStyle,
      hairColor: state.hairColor,
      eyeColor: state.eyeColor
    };
  }

  function persistPrefs() {
    const cfg = getAvatarCfg();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        ...cfg,
        manual: state.manual
      }));
    } catch {}
    if (typeof host.onAvatarUpdate === 'function') host.onAvatarUpdate(cfg);
  }
  if (typeof host.onAvatarUpdate === 'function') host.onAvatarUpdate(getAvatarCfg());

  function runReconstruction() {
    recon = RAE.reconstructMeasurementsFromSilhouettes({
      heightCm: state.heightCm,
      frontMask: state.photos.front?.mask || null,
      sideMask: state.photos.side?.mask || null,
      backMask: state.photos.back?.mask || null,
      manual: state.manual
    });
    state.viewMode = recon.viewMode;
    state.warnings = recon.warnings;
    meshData = RAE.buildSculptedHumanGeometryData(recon.values, { radialSegments: state.radialSegments });
    validation = RAE.validateAvatarAsset(meshData);
    rebuildAvatarScene();
    persistPrefs();
    state.status = `Reconstructed (${recon.viewMode}): ${validation.vertexCount} verts, ${validation.triangleCount} tris, ${validation.boneCount} bones.`;
    renderChrome();
  }

  function buildRiggedGroup(THREE, renderer) {
    const root = new THREE.Group();
    root.name = 'RealAvatar_3000';

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(meshData.positions.slice(), 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(meshData.uvs.slice(), 2));
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(meshData.skinIndices.slice(), 4));
    geo.setAttribute('skinWeight', new THREE.BufferAttribute(meshData.skinWeights.slice(), 4));
    geo.setIndex(new THREE.BufferAttribute(meshData.indices.slice(), 1));
    geo.computeVertexNormals();

    const skinTex = createSkinPbrTexture(THREE, state.skinColor, renderer.capabilities.getMaxAnisotropy());
    const skinMat = new THREE.MeshPhysicalMaterial({
      map: skinTex,
      roughness: state.roughness,
      metalness: 0.0,
      sheen: 0.16,
      sheenColor: new THREE.Color(0xffd6c2),
      wireframe: state.wireframe
    });

    const bones = [];
    const boneByName = new Map();
    for (const bd of meshData.bones) {
      const b = new THREE.Bone();
      b.name = bd.name;
      boneByName.set(bd.name, b);
      bones.push(b);
    }
    for (const bd of meshData.bones) {
      const b = boneByName.get(bd.name);
      if (bd.parent && boneByName.has(bd.parent)) {
        const pDef = meshData.bones.find(x => x.name === bd.parent);
        b.position.set(
          bd.position[0] - pDef.position[0],
          bd.position[1] - pDef.position[1],
          bd.position[2] - pDef.position[2]
        );
        boneByName.get(bd.parent).add(b);
      } else {
        b.position.set(bd.position[0], bd.position[1], bd.position[2]);
      }
    }

    const skinned = new THREE.SkinnedMesh(geo, skinMat);
    skinned.name = 'AvatarBody';
    skinned.castShadow = true;
    skinned.receiveShadow = true;
    skinned.add(boneByName.get('Hips'));
    const skeleton = new THREE.Skeleton(bones);
    skinned.bind(skeleton);
    root.add(skinned);

    // Eyes attached to Head bone
    const headBone = boneByName.get('Head');
    const H = meshData.heightM;
    if (headBone) {
      const scleraMat = new THREE.MeshPhysicalMaterial({ color: 0xf8f9fa, roughness: 0.12, clearcoat: 0.9 });
      const irisMat = new THREE.MeshStandardMaterial({ color: state.eyeColor, roughness: 0.2 });
      for (const sx of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(H * 0.0075, 14, 12), scleraMat);
        eye.position.set(sx * H * 0.017, H * 0.056, H * 0.051);
        const iris = new THREE.Mesh(new THREE.SphereGeometry(H * 0.0038, 12, 10), irisMat);
        iris.position.set(0, 0, H * 0.0056);
        eye.add(iris);
        headBone.add(eye);
      }

      // Sculpted hair cap / bun
      if (state.hairStyle !== 'none') {
        const hairMat = new THREE.MeshStandardMaterial({ color: state.hairColor, roughness: 0.72, metalness: 0.04 });
        const cap = new THREE.Mesh(new THREE.SphereGeometry(H * 0.052, 22, 18, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
        cap.scale.set(0.96, 1.06, 1.12);
        cap.position.set(0, H * 0.068, -H * 0.002);
        cap.castShadow = true;
        headBone.add(cap);
        if (state.hairStyle === 'bun') {
          const bun = new THREE.Mesh(new THREE.SphereGeometry(H * 0.025, 16, 14), hairMat);
          bun.position.set(0, H * 0.072, -H * 0.062);
          bun.castShadow = true;
          headBone.add(bun);
        }
      }
    }

    const helper = new THREE.SkeletonHelper(skinned);
    helper.visible = state.showSkeleton;
    return { root, skinned, bones, boneByName, helper };
  }

  function applyFkPose() {
    if (!threeCtx?.avatar) return;
    const bm = threeCtx.avatar.boneByName;
    const d2r = Math.PI / 180;
    const setR = (name, rx, ry, rz) => {
      const b = bm.get(name);
      if (b) b.rotation.set(rx * d2r, ry * d2r, rz * d2r);
    };
    setR('Head', 0, state.fk.headYaw, 0);
    setR('Spine', state.fk.spineBend, 0, 0);
    setR('LeftUpperArm', 0, 0, state.fk.armRaise);
    setR('RightUpperArm', 0, 0, -state.fk.armRaise);
    setR('LeftForearm', -state.fk.elbowBend, 0, 0);
    setR('RightForearm', -state.fk.elbowBend, 0, 0);
    setR('LeftUpperLeg', state.fk.legSwing, 0, 0);
    setR('RightUpperLeg', -state.fk.legSwing, 0, 0);
    threeCtx.requestRender();
  }

  function rebuildAvatarScene() {
    if (!threeCtx) return;
    const { scene, THREE, renderer } = threeCtx;
    if (threeCtx.avatar) {
      scene.remove(threeCtx.avatar.root);
      scene.remove(threeCtx.avatar.helper);
      threeCtx.avatar.skinned.geometry.dispose();
      threeCtx.avatar.skinned.material.map?.dispose();
      threeCtx.avatar.skinned.material.dispose();
    }
    threeCtx.avatar = buildRiggedGroup(THREE, renderer);
    scene.add(threeCtx.avatar.root);
    scene.add(threeCtx.avatar.helper);
    applyFkPose();
    threeCtx.requestRender();
  }

  function setCameraPreset(preset) {
    if (!threeCtx) return;
    const H = meshData.heightM;
    const cy = H * 0.54;
    const d = H * 1.48;
    const map = {
      front: [0, cy + 0.04, d],
      back: [0, cy + 0.04, -d],
      left: [-d, cy + 0.04, 0],
      right: [d, cy + 0.04, 0],
      iso: [d * 0.65, cy + 0.25, d * 0.78]
    };
    const p = map[preset] || map.front;
    threeCtx.camera.position.set(p[0], p[1], p[2]);
    threeCtx.controls.target.set(0, cy, 0);
    threeCtx.controls.update();
    threeCtx.requestRender();
  }

  async function initWebGL(mountEl) {
    if (!mountEl || threeCtx || disposed) return;
    try {
      const libs = await loadThreeWithExporters();
      if (disposed) return;
      const { THREE, OrbitControls, RoomEnvironment } = libs;
      const isSw = detectSoftwareGl();

      const renderer = new THREE.WebGLRenderer({ antialias: !isSw, powerPreference: 'high-performance' });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;
      renderer.setPixelRatio(isSw ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      renderer.shadowMap.enabled = !isSw;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.setSize(mountEl.clientWidth || 640, mountEl.clientHeight || 520);
      mountEl.innerHTML = '';
      mountEl.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0xc1c7d0);
      scene.fog = new THREE.Fog(0xc1c7d0, 7, 18);

      const pmrem = new THREE.PMREMGenerator(renderer);
      scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      pmrem.dispose();

      const hemi = new THREE.HemisphereLight(0xf3f7ff, 0x808792, 0.95);
      const key = new THREE.DirectionalLight(0xfff4e6, 1.45);
      key.position.set(2.2, 3.6, 2.8);
      key.castShadow = !isSw;
      key.shadow.mapSize.set(1024, 1024);
      const rim = new THREE.DirectionalLight(0xcfe5ff, 0.65);
      rim.position.set(-2.2, 1.8, -2.5);
      scene.add(hemi, key, rim);

      const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(14, 14),
        new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.92 })
      );
      floor.rotation.x = -Math.PI / 2;
      floor.receiveShadow = true;
      scene.add(floor);
      const grid = new THREE.GridHelper(6, 30, 0x94a3b8, 0xcbd5e1);
      grid.position.y = 0.002;
      scene.add(grid);

      const camera = new THREE.PerspectiveCamera(35, (mountEl.clientWidth || 640) / Math.max(1, mountEl.clientHeight || 520), 0.1, 40);
      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = !isSw;
      controls.minDistance = 0.55;
      controls.maxDistance = 6.0;

      const requestRender = () => {
        if (disposed) return;
        cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(() => {
          if (disposed) return;
          controls.update();
          renderer.render(scene, camera);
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

      threeCtx = { ...libs, scene, camera, renderer, controls, ro, requestRender, hemi, key, rim, avatar: null };
      rebuildAvatarScene();
      setCameraPreset('front');
    } catch (err) {
      state.status = '3D WebGL unavailable: ' + String(err?.message || err);
      renderChrome();
    }
  }

  async function exportAvatar(format) {
    if (!threeCtx?.avatar) return;
    const emit = (data, fn, mime, size) => {
      const runDownload = () => {
        if (typeof host.download === 'function') host.download(data, fn, mime);
        else localDownload(data, fn, mime);
        state.status = `Exported ${fn} (${size} bytes).`;
        renderChrome();
      };
      if (typeof host.guardSaveExport === 'function') {
        host.guardSaveExport(format, fn, () => size, runDownload);
      } else {
        state.status = 'Payment confirmation via DANA is required before exporting files.';
        renderChrome();
      }
    };
    if (format === 'glb' || format === 'gltf') {
      const exporter = new threeCtx.GLTFExporter();
      const binary = format === 'glb';
      exporter.parse(
        threeCtx.avatar.root,
        result => {
          const out = binary ? new Uint8Array(result) : JSON.stringify(result, null, 2);
          emit(out, `real-avatar.${format}`, binary ? 'model/gltf-binary' : 'model/gltf+json', binary ? out.byteLength : out.length);
        },
        err => {
          state.status = `Export failed: ${String(err?.message || err)}`;
          renderChrome();
        },
        { binary }
      );
    } else if (format === 'obj') {
      const text = new threeCtx.OBJExporter().parse(threeCtx.avatar.root);
      emit(text, 'real-avatar.obj', 'text/plain', text.length);
    } else if (format === 'usdz') {
      if (!threeCtx.USDZExporter) {
        state.status = 'USDZ exporter module unavailable in this browser.';
        renderChrome();
        return;
      }
      try {
        const exporter = new threeCtx.USDZExporter();
        const arraybuf = await exporter.parseAsync(threeCtx.avatar.root);
        const bytes = new Uint8Array(arraybuf);
        emit(bytes, 'real-avatar.usdz', 'model/vnd.usdz+zip', bytes.byteLength);
      } catch (err) {
        state.status = `USDZ export failed: ${String(err?.message || err)}`;
        renderChrome();
      }
    }
  }

  function renderRightBody() {
    if (state.rightTab === 'measure') {
      const provCls = p => p === 'manual-verified' ? 'ok' : (p === 'photo-multi-view' ? 'info' : 'warn');
      return `<div class="ra3-card"><h4>Engineering Measurements</h4>
        ${Object.entries(recon.records).map(([k, r]) => `
          <div style="border-bottom:1px solid #262e38;padding:4px 0">
            <div style="display:flex;justify-content:space-between;align-items:center;font-size:10px">
              <b>${esc(k)}</b>
              <span class="ra3-pill ${provCls(r.provenance)}">${esc(r.provenance)} · ${r.confidencePct}%</span>
            </div>
            <input type="number" step="0.5" data-ra-meas="${esc(k)}" value="${r.valueCm}" style="width:100%;margin-top:2px;background:#0f172a;border:1px solid #334155;color:#fff;font-size:11px;padding:2px 5px;border-radius:2px">
          </div>
        `).join('')}
      </div>`;
    }
    if (state.rightTab === 'rig') {
      return `
        <div class="ra3-card"><h4>Pose Presets</h4>
          <div style="display:flex;flex-wrap:wrap;gap:4px">
            ${[['apose', 'A-Pose'], ['tpose', 'T-Pose'], ['relaxed', 'Relaxed'], ['walk', 'Walk']].map(([id, lbl]) =>
              `<button type="button" class="ra3-btn ${state.pose === id ? 'on' : ''}" data-ra-pose="${id}">${lbl}</button>`
            ).join('')}
          </div>
        </div>
        <div class="ra3-card"><h4>FK Joint Controls (${validation.boneCount} Bones)</h4>
          ${[['headYaw', 'Head Yaw', -45, 45], ['spineBend', 'Spine Bend', -20, 25], ['armRaise', 'Arm Raise', -20, 85], ['elbowBend', 'Elbow Bend', 0, 95], ['legSwing', 'Leg Swing', -25, 25]].map(([k, lbl, mn, mx]) =>
            `<div class="ra3-field"><label><span>${lbl}</span><span>${state.fk[k]}°</span></label><input type="range" min="${mn}" max="${mx}" value="${state.fk[k]}" data-ra-fk="${k}"></div>`
          ).join('')}
          <label style="display:flex;align-items:center;gap:5px;font-size:10.5px;margin-top:4px"><input type="checkbox" id="ra3SkelChk" ${state.showSkeleton ? 'checked' : ''}> Show Skeleton Rig Overlay</label>
        </div>
      `;
    }
    if (state.rightTab === 'texture') {
      return `<div class="ra3-card"><h4>Skin, Eyes &amp; Hair PBR</h4>
        <div class="ra3-field"><label>Skin Tone</label><input type="color" id="ra3SkinInp" value="${esc(state.skinColor)}"></div>
        <div class="ra3-field"><label>Skin Roughness (${state.roughness})</label><input type="range" min="0.25" max="0.9" step="0.02" id="ra3RoughInp" value="${state.roughness}"></div>
        <div class="ra3-field"><label>Hair Style</label><select id="ra3HairSel">
          <option value="bun" ${state.hairStyle === 'bun' ? 'selected' : ''}>Low Bun</option>
          <option value="short" ${state.hairStyle === 'short' ? 'selected' : ''}>Short Cap</option>
          <option value="none" ${state.hairStyle === 'none' ? 'selected' : ''}>None (Mannequin)</option>
        </select></div>
        <div class="ra3-field"><label>Hair Color</label><input type="color" id="ra3HairCol" value="${esc(state.hairColor)}"></div>
        <div class="ra3-field"><label>Eye Color</label><input type="color" id="ra3EyeCol" value="${esc(state.eyeColor)}"></div>
        <button type="button" class="ra3-btn primary" style="width:100%" data-ra-act="applyTex">Apply Material</button>
      </div>`;
    }
    return `
      <div class="ra3-card"><h4>Export Validation <span class="ra3-pill ${validation.valid ? 'ok' : 'err'}" style="float:right">${validation.valid ? 'VALID' : 'CHECK'}</span></h4>
        ${validation.checks.map(c => `<div style="border-bottom:1px solid #262e38;padding:4px 0;font-size:10px"><div style="display:flex;justify-content:space-between"><b>${esc(c.label)}</b><span class="ra3-pill ${c.ok ? 'ok' : 'err'}">${c.ok ? 'PASS' : 'FAIL'}</span></div><div style="color:#94a3b8">${esc(c.detail)}</div></div>`).join('')}
      </div>
      <div class="ra3-card"><h4>Export Avatar</h4>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:5px">
          <button type="button" class="ra3-btn primary" data-ra-exp="glb">GLB (Binary)</button>
          <button type="button" class="ra3-btn primary" data-ra-exp="gltf">GLTF (JSON)</button>
          <button type="button" class="ra3-btn" data-ra-exp="obj">OBJ Geometry</button>
          <button type="button" class="ra3-btn" data-ra-exp="usdz">USDZ (AR)</button>
        </div>
        <button type="button" class="ra3-btn" style="width:100%;margin-top:6px" data-ra-act="sendToFit">Open in Virtual Fitting 3000</button>
      </div>
    `;
  }

  function renderChrome() {
    const rb = container.querySelector('#ra3RightBody');
    if (rb) rb.innerHTML = renderRightBody();
    const stBar = container.querySelector('#ra3StatusBar');
    if (stBar) {
      stBar.innerHTML = `<span><b>${esc(state.status)}</b></span><span>Mode: <b>${esc(state.viewMode)}</b></span><span>Verts: <b>${validation.vertexCount.toLocaleString()}</b></span><span>Tris: <b>${validation.triangleCount.toLocaleString()}</b></span><span>Bones: <b>${validation.boneCount}</b></span>`;
    }
    const slots = container.querySelector('#ra3PhotoSlots');
    if (slots) {
      slots.innerHTML = ['front', 'side', 'back'].map(slot => {
        const p = state.photos[slot];
        return `<div class="ra3-slot" data-ra-slot="${slot}">${p && isSafeImageDataUrl(p.url) ? `<img src="${esc(p.url)}" alt="${esc(slot)}">` : `<span>+ ${slot.toUpperCase()}</span>`}</div>`;
      }).join('');
    }
    const warnEl = container.querySelector('#ra3Warnings');
    if (warnEl) {
      warnEl.innerHTML = state.warnings.map(w => `<div style="font-size:9.5px;color:#fde68a;background:#451a03;border:1px solid #92400e;padding:4px;border-radius:3px;margin-top:4px">${esc(w)}</div>`).join('');
    }
  }

  container.innerHTML = `
    <div class="ra3-root">
      <div class="ra3-top">
        <span class="ra3-brand">Real Avatar 3D Engine 3000</span>
        <button type="button" class="ra3-btn primary" data-ra-act="reconstruct">Reconstruct 3D</button>
        <button type="button" class="ra3-btn" data-ra-act="sendToFit">Send to Virtual Fitting</button>
        <div style="flex:1"></div>
        <button type="button" class="ra3-btn" data-ra-act="toggleFull">Fullscreen</button>
      </div>
      <div class="ra3-body">
        <aside class="ra3-side">
          <div class="ra3-scroll">
            <div class="ra3-card">
              <h4>Reference Photos (Local Only)</h4>
              <label style="display:flex;align-items:flex-start;gap:5px;font-size:9.5px;margin-bottom:6px;color:#cbd5e1">
                <input type="checkbox" id="ra3ConsentChk">
                <span>I authorize local browser processing of these photos. Images are never uploaded or used for training.</span>
              </label>
              <div class="ra3-slot-grid" id="ra3PhotoSlots"></div>
              <div style="display:flex;gap:4px;margin-top:6px">
                <button type="button" class="ra3-btn primary" style="flex:1" data-ra-act="reconstruct">Reconstruct</button>
                <button type="button" class="ra3-btn danger" data-ra-act="wipePhotos">Delete</button>
              </div>
              <div id="ra3Warnings"></div>
            </div>
            <div class="ra3-card">
              <h4>Reconstruction Settings</h4>
              <div class="ra3-field"><label>Height (cm)</label><input type="number" min="120" max="220" step="1" id="ra3HeightInp" value="${state.heightCm}"></div>
              <div class="ra3-field"><label>Mesh Detail</label><select id="ra3SegSel"><option value="24">Standard (24 seg)</option><option value="32" selected>High (32 seg)</option><option value="44">Ultra (44 seg)</option></select></div>
            </div>
            <div class="ra3-card">
              <h4>Existing Avatar Assets</h4>
              <button type="button" class="ra3-btn" style="width:100%;margin-bottom:4px" data-ra-act="loadLegacyFile">Upload GLB / GLTF / OBJ / STL</button>
              <button type="button" class="ra3-btn" style="width:100%" data-ra-act="switchAvatarTab">Open Legacy Inspector</button>
            </div>
          </div>
        </aside>

        <div class="ra3-center">
          <div class="ra3-canvas" id="ra3CanvasMount"></div>
          <div class="ra3-vtools">
            <button type="button" class="ra3-btn" data-ra-cam="front">Front</button>
            <button type="button" class="ra3-btn" data-ra-cam="back">Back</button>
            <button type="button" class="ra3-btn" data-ra-cam="left">Left</button>
            <button type="button" class="ra3-btn" data-ra-cam="right">Right</button>
            <button type="button" class="ra3-btn" data-ra-cam="iso">360°</button>
            <button type="button" class="ra3-btn" data-ra-act="toggleWire">Wire</button>
            <button type="button" class="ra3-btn" data-ra-act="toggleSkel">Rig</button>
          </div>
        </div>

        <aside class="ra3-side right">
          <div class="ra3-tabs">
            ${[['measure', 'Measure'], ['rig', 'Rig'], ['texture', 'Texture'], ['export', 'Export']].map(([k, l]) =>
              `<button type="button" class="${state.rightTab === k ? 'on' : ''}" data-ra-rtab="${k}">${l}</button>`
            ).join('')}
          </div>
          <div class="ra3-scroll" id="ra3RightBody"></div>
        </aside>
      </div>
      <div class="ra3-status" id="ra3StatusBar"></div>
      <input type="file" id="ra3PhotoInput" accept="image/png,image/jpeg,image/webp" hidden>
    </div>
  `;

  let pendingSlot = 'front';
  const onClick = e => {
    const camBtn = e.target.closest('[data-ra-cam]');
    if (camBtn) return setCameraPreset(camBtn.dataset.raCam);

    const rtab = e.target.closest('[data-ra-rtab]');
    if (rtab) {
      state.rightTab = rtab.dataset.raRtab;
      container.querySelectorAll('[data-ra-rtab]').forEach(b => b.classList.toggle('on', b.dataset.raRtab === state.rightTab));
      return renderChrome();
    }

    const slot = e.target.closest('[data-ra-slot]');
    if (slot) {
      if (!state.consent) {
        state.status = 'Please check the photo consent box first.';
        return renderChrome();
      }
      pendingSlot = slot.dataset.raSlot;
      container.querySelector('#ra3PhotoInput')?.click();
      return;
    }

    const poseBtn = e.target.closest('[data-ra-pose]');
    if (poseBtn) {
      const p = poseBtn.dataset.raPose;
      state.pose = p;
      if (p === 'apose') state.fk = { headYaw: 0, spineBend: 0, armRaise: 0, elbowBend: 0, legSwing: 0 };
      else if (p === 'tpose') state.fk = { headYaw: 0, spineBend: 0, armRaise: 65, elbowBend: 0, legSwing: 0 };
      else if (p === 'relaxed') state.fk = { headYaw: 4, spineBend: 3, armRaise: -8, elbowBend: 18, legSwing: 0 };
      else if (p === 'walk') state.fk = { headYaw: 0, spineBend: 4, armRaise: 12, elbowBend: 22, legSwing: 18 };
      applyFkPose();
      return renderChrome();
    }

    const expBtn = e.target.closest('[data-ra-exp]');
    if (expBtn) return exportAvatar(expBtn.dataset.raExp);

    const actBtn = e.target.closest('[data-ra-act]');
    if (!actBtn) return;
    const act = actBtn.dataset.raAct;
    if (act === 'reconstruct') runReconstruction();
    else if (act === 'wipePhotos') { state.photos = { front: null, side: null, back: null }; runReconstruction(); }
    else if (act === 'toggleWire') { state.wireframe = !state.wireframe; rebuildAvatarScene(); }
    else if (act === 'toggleSkel') { state.showSkeleton = !state.showSkeleton; if (threeCtx?.avatar) threeCtx.avatar.helper.visible = state.showSkeleton; threeCtx?.requestRender(); }
    else if (act === 'applyTex') { rebuildAvatarScene(); persistPrefs(); }
    else if (act === 'toggleFull') { state.fullscreen = !state.fullscreen; container.querySelector('.ra3-root')?.classList.toggle('full', state.fullscreen); }
    else if (act === 'sendToFit' && typeof host.openFitting === 'function') host.openFitting(recon.values, getAvatarCfg());
    else if (act === 'loadLegacyFile' && typeof host.pickAvatarFile === 'function') host.pickAvatarFile();
    else if (act === 'switchAvatarTab' && typeof host.showLegacyInspector === 'function') host.showLegacyInspector();
  };

  const onChange = e => {
    const t = e.target;
    if (t.id === 'ra3ConsentChk') { state.consent = t.checked; if (!t.checked) state.photos = { front: null, side: null, back: null }; renderChrome(); }
    else if (t.id === 'ra3HeightInp') { state.heightCm = Number(t.value) || 170; runReconstruction(); }
    else if (t.id === 'ra3SegSel') { state.radialSegments = Number(t.value) || 32; runReconstruction(); }
    else if (t.id === 'ra3SkelChk') { state.showSkeleton = t.checked; if (threeCtx?.avatar) threeCtx.avatar.helper.visible = t.checked; threeCtx?.requestRender(); }
    else if (t.id === 'ra3SkinInp') { state.skinColor = t.value; rebuildAvatarScene(); persistPrefs(); }
    else if (t.id === 'ra3RoughInp') { state.roughness = Number(t.value) || 0.54; rebuildAvatarScene(); }
    else if (t.id === 'ra3HairSel') { state.hairStyle = t.value; rebuildAvatarScene(); persistPrefs(); }
    else if (t.id === 'ra3HairCol') { state.hairColor = t.value; rebuildAvatarScene(); persistPrefs(); }
    else if (t.id === 'ra3EyeCol') { state.eyeColor = t.value; rebuildAvatarScene(); persistPrefs(); }
    else if (t.dataset.raMeas) { state.manual[t.dataset.raMeas] = Number(t.value) || 0; runReconstruction(); }
    else if (t.id === 'ra3PhotoInput') {
      const f = t.files?.[0];
      if (f && state.consent && /^image\/(png|jpeg|webp)$/i.test(f.type)) {
        if (f.size > MAX_PHOTO_BYTES) {
          state.status = 'Reference photo too large (max 10 MB).';
          renderChrome();
        } else {
          const rd = new FileReader();
          rd.onload = () => {
            const url = String(rd.result || '');
            if (!isSafeImageDataUrl(url)) {
              state.status = 'Unsupported image format.';
              renderChrome();
              return;
            }
            const img = new Image();
            img.onload = () => {
              const mask = extractSilhouetteMaskFromImage(img);
              state.photos[pendingSlot] = { url, mask };
              if (pendingSlot === 'front' && mask.skinHex) state.skinColor = mask.skinHex;
              runReconstruction();
            };
            img.src = url;
          };
          rd.readAsDataURL(f);
        }
      }
      t.value = '';
    }
  };

  const onInput = e => {
    if (e.target.dataset?.raFk) {
      state.fk[e.target.dataset.raFk] = Number(e.target.value) || 0;
      applyFkPose();
      const lblSpan = e.target.previousElementSibling?.querySelector('span:last-child');
      if (lblSpan) lblSpan.textContent = `${state.fk[e.target.dataset.raFk]}°`;
    }
  };

  container.addEventListener('click', onClick);
  container.addEventListener('change', onChange);
  container.addEventListener('input', onInput);

  renderChrome();
  initWebGL(container.querySelector('#ra3CanvasMount'));

  return {
    destroy() {
      disposed = true;
      cancelAnimationFrame(rafId);
      container.removeEventListener('click', onClick);
      container.removeEventListener('change', onChange);
      container.removeEventListener('input', onInput);
      if (threeCtx) {
        threeCtx.ro.disconnect();
        threeCtx.controls.dispose();
        threeCtx.renderer.dispose();
        threeCtx = null;
      }
    }
  };
}
