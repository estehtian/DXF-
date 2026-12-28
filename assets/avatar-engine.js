// Independent 3D Avatar Import Adapter & Validator for AI FASHION ENGINEERING 3000.
// Supports documented interoperable formats: OBJ, GLB, GLTF, STL.
// Honestly inspects proprietary .mod files WITHOUT fabricating geometry conversion.

const SUPPORTED_EXTS = new Set(['obj', 'glb', 'gltf', 'stl']);

export function getFileExt(name = '') {
  const m = String(name).toLowerCase().match(/\.([a-z0-9]+)$/);
  return m ? m[1] : '';
}

export function extractAsciiStrings(bytes, minLen = 5, maxCount = 32) {
  const out = [];
  const seen = new Set();
  let cur = '';
  const limit = Math.min(bytes.length, 256 * 1024); // inspect first 256 KB safely
  for (let i = 0; i < limit; i++) {
    const b = bytes[i];
    if (b >= 32 && b <= 126) {
      cur += String.fromCharCode(b);
    } else {
      if (cur.length >= minLen && cur.length <= 64 && /[A-Za-z]{3,}/.test(cur)) {
        const clean = cur.trim();
        if (clean && !seen.has(clean)) {
          seen.add(clean);
          out.push(clean);
          if (out.length >= maxCount) break;
        }
      }
      cur = '';
    }
  }
  return out;
}

export async function sha256Hex(arrayBuffer) {
  try {
    if (globalThis.crypto?.subtle?.digest) {
      const digest = await globalThis.crypto.subtle.digest('SHA-256', arrayBuffer);
      return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
    }
  } catch {}
  return null;
}

// Pure binary inspection adapter for proprietary .mod files (works in browser and Node).
export async function analyzeModFile(fileName, arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer);
  const headerSlice = bytes.slice(0, 24);
  const headerHex = [...headerSlice].map(b => b.toString(16).padStart(2, '0')).join(' ');
  const headerAscii = [...headerSlice].map(b => (b >= 32 && b <= 126 ? String.fromCharCode(b) : '.')).join('');
  const digest = await sha256Hex(arrayBuffer);
  const strings = extractAsciiStrings(bytes, 5, 28);
  const likelyKeywords = strings.filter(s => /eva|avatar|body|mesh|bone|joint|rig|height|chest|waist|hip|bust|morph|skin/i.test(s));

  return {
    supported: false,
    format: 'proprietary-mod',
    fileName,
    byteSize: bytes.byteLength,
    sha256: digest,
    headerHex,
    headerAscii,
    keywordHints: likelyKeywords.slice(0, 16),
    metadataStrings: strings.slice(0, 16),
    limitationId:
      'Format biner .mod bersifat proprietary tanpa spesifikasi terbuka maupun SDK resmi di runtime ini. File asli dipertahankan tanpa modifikasi dan tidak dilakukan konversi palsu.',
    limitationEn:
      'The .mod binary format is proprietary with no open public specification or authorized SDK in this runtime. The original file is preserved unmodified and no fabricated conversion is performed.',
    limitationHe:
      'פורמט הקובץ הבינארי .mod הינו קנייני ללא מפרט ציבורי פתוח או SDK מורשה בסביבה זו. הקובץ המקורי נשמר ללא שינוי ולא מבוצעת המרה מזויפת.',
    workflowId: [
      'Buka file .mod asli di software CAD berlisensi yang kompatibel.',
      'Ekspor avatar ke format terbuka: GLB (disarankan), GLTF, OBJ, atau STL.',
      'Unggah file hasil ekspor ke Avatar Studio untuk memuat mesh 3D, skeleton/rig (jika tersedia), dan validasi otomatis.'
    ],
    workflowEn: [
      'Open the original .mod file in compatible licensed CAD software.',
      'Export the avatar to an interoperable format: GLB (recommended), GLTF, OBJ, or STL.',
      'Upload the exported file into Avatar Studio to load the 3D mesh, skeleton/rig (if present), and run automatic validation.'
    ],
    workflowHe: [
      'פתח את קובץ ה-.mod המקורי בתוכנת CAD מורשית ותואמת.',
      'ייצא את האווטאר לפורמט פתוח: GLB (מומלץ), GLTF, OBJ או STL.',
      'העלה את הקובץ המיוצא ל-Avatar Studio כדי לטעון את מודל התלת-ממד, השלד/ריג (אם קיים) ולאמת אוטומטית.'
    ]
  };
}

const MAX_AVATAR_BYTES = 50 * 1024 * 1024;

async function importThreeModule(bare, fallbacks) {
  const candidates = [bare, ...fallbacks];
  let lastErr = null;
  for (const spec of candidates) {
    try {
      return await import(spec);
    } catch (err) {
      lastErr = err;
    }
  }
  throw new Error(`3D loader module is unavailable (${lastErr?.name || 'LoadError'}).`);
}

// Load and validate OBJ, GLB, GLTF, or STL in browser using locally hosted Three.js loaders.
export async function loadAvatarFile(file) {
  const name = String(file?.name || 'avatar');
  const ext = getFileExt(name);
  if (Number(file?.size) > MAX_AVATAR_BYTES) {
    throw new Error('Avatar file exceeds maximum size limit (50 MB).');
  }
  const buf = await file.arrayBuffer();
  if (buf.byteLength > MAX_AVATAR_BYTES) {
    throw new Error('Avatar file exceeds maximum size limit (50 MB).');
  }

  if (ext === 'mod') {
    return analyzeModFile(name, buf);
  }
  if (!SUPPORTED_EXTS.has(ext)) {
    throw new Error(`Unsupported avatar format ".${ext || '?'}". Use GLB, GLTF, OBJ, STL, or inspect .mod.`);
  }

  const THREE = await importThreeModule('three', [
    '/vendor/three/build/three.module.js',
    './vendor/three/build/three.module.js',
    '../vendor/three/build/three.module.js'
  ]);
  const digest = await sha256Hex(buf);
  let root = null;
  let hasAnimations = false;

  if (ext === 'obj') {
    const { OBJLoader } = await importThreeModule('three/addons/loaders/OBJLoader.js', [
      '/vendor/three/examples/jsm/loaders/OBJLoader.js',
      './vendor/three/examples/jsm/loaders/OBJLoader.js',
      '../vendor/three/examples/jsm/loaders/OBJLoader.js'
    ]);
    const text = new TextDecoder('utf-8').decode(buf);
    root = new OBJLoader().parse(text);
  } else if (ext === 'stl') {
    const { STLLoader } = await importThreeModule('three/addons/loaders/STLLoader.js', [
      '/vendor/three/examples/jsm/loaders/STLLoader.js',
      './vendor/three/examples/jsm/loaders/STLLoader.js',
      '../vendor/three/examples/jsm/loaders/STLLoader.js'
    ]);
    const geo = new STLLoader().parse(buf);
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.55, metalness: 0.08 });
    root = new THREE.Mesh(geo, mat);
  } else if (ext === 'glb' || ext === 'gltf') {
    const { GLTFLoader } = await importThreeModule('three/addons/loaders/GLTFLoader.js', [
      '/vendor/three/examples/jsm/loaders/GLTFLoader.js',
      './vendor/three/examples/jsm/loaders/GLTFLoader.js',
      '../vendor/three/examples/jsm/loaders/GLTFLoader.js'
    ]);
    const loader = new GLTFLoader();
    const gltf = await new Promise((resolve, reject) => {
      if (ext === 'glb') {
        loader.parse(buf, '', resolve, reject);
      } else {
        const text = new TextDecoder('utf-8').decode(buf);
        loader.parse(text, '', resolve, reject);
      }
    });
    root = gltf.scene || gltf.scenes?.[0];
    hasAnimations = Array.isArray(gltf.animations) && gltf.animations.length > 0;
  }

  if (!root) throw new Error('Loaded model contains no scene root.');

  let meshCount = 0;
  let vertexCount = 0;
  let triangleCount = 0;
  let boneCount = 0;
  let skinnedMeshCount = 0;

  root.traverse(obj => {
    if (obj.isBone) boneCount++;
    if (obj.isSkinnedMesh) skinnedMeshCount++;
    if (obj.isMesh && obj.geometry) {
      meshCount++;
      obj.castShadow = true;
      obj.receiveShadow = true;
      const pos = obj.geometry.attributes?.position;
      if (pos) vertexCount += pos.count;
      const idx = obj.geometry.index;
      if (idx) triangleCount += Math.floor(idx.count / 3);
      else if (pos) triangleCount += Math.floor(pos.count / 3);
      // Ensure OBJ/STL meshes without materials get a clean satin studio material
      if (!obj.material) {
        obj.material = new THREE.MeshStandardMaterial({ color: 0xd8c9be, roughness: 0.58, metalness: 0.04 });
      }
    }
  });

  if (meshCount === 0) {
    throw new Error('File parsed cleanly, but contains zero renderable meshes.');
  }

  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  // Heuristic unit detection: many OBJ/STL exports are in mm (~1600) or cm (~165) instead of meters (~1.65)
  const rawMax = Math.max(size.x, size.y, size.z, 1e-6);
  let scaleFactor = 1;
  let detectedUnit = 'm';
  if (rawMax > 500) { scaleFactor = 0.001; detectedUnit = 'mm'; }
  else if (rawMax > 10) { scaleFactor = 0.01; detectedUnit = 'cm'; }

  // Normalize onto studio floor y = 0, centered on X/Z
  const wrapper = new THREE.Group();
  wrapper.name = `CustomAvatar:${name}`;
  root.scale.multiplyScalar(scaleFactor);
  root.updateMatrixWorld(true);
  const scaledBox = new THREE.Box3().setFromObject(root);
  const scaledCenter = new THREE.Vector3();
  const scaledSize = new THREE.Vector3();
  scaledBox.getCenter(scaledCenter);
  scaledBox.getSize(scaledSize);
  root.position.x -= scaledCenter.x;
  root.position.z -= scaledCenter.z;
  root.position.y -= scaledBox.min.y;
  wrapper.add(root);

  const warnings = [];
  if (boneCount === 0) warnings.push('No skeleton/rig bones found (static mesh only).');
  if (detectedUnit !== 'm') warnings.push(`Auto-scaled from estimated ${detectedUnit} to meters (${scaleFactor}×).`);

  return {
    supported: true,
    format: ext,
    fileName: name,
    byteSize: buf.byteLength,
    sha256: digest,
    object3d: wrapper,
    metrics: {
      meshCount,
      vertexCount,
      triangleCount,
      boneCount,
      skinnedMeshCount,
      hasAnimations,
      detectedUnit,
      widthCm: Math.round(scaledSize.x * 1000) / 10,
      heightCm: Math.round(scaledSize.y * 1000) / 10,
      depthCm: Math.round(scaledSize.z * 1000) / 10
    },
    warnings
  };
}
