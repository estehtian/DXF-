const MODULES = [
  ['garment', 'Garment Design'], ['fabric', 'Fabric Analysis'], ['graphic', 'Graphic Direction'],
  ['artwork', 'Textile Artwork'], ['trim', 'Trim & Details'], ['snapshot', 'Product Snapshot'], ['tryon', 'Try-On Review']
];

const style = document.createElement('style');
style.textContent = `
#future-ai-launch{position:fixed;right:20px;bottom:20px;z-index:9998;border:0;border-radius:999px;padding:12px 17px;background:linear-gradient(110deg,#174ea6,#6d28d9);color:#fff;font:700 13px/1.2 system-ui;box-shadow:0 8px 28px #17255455;cursor:pointer}
#future-ai-panel{position:fixed;right:20px;bottom:76px;z-index:9999;width:min(430px,calc(100vw - 28px));max-height:min(78vh,760px);overflow:auto;background:#101a2c;color:#e8eefb;border:1px solid #3b5275;border-radius:16px;padding:16px;box-shadow:0 18px 60px #02061788;font:13px/1.5 system-ui}
#future-ai-panel[hidden]{display:none}
#future-ai-panel h2{font-size:17px;margin:0 0 4px;color:#fff}
#future-ai-panel p{color:#aabbd4;margin:0 0 12px}
#future-ai-panel label{display:block;color:#cbd5e1;margin:10px 0 5px}
#future-ai-panel select,#future-ai-panel textarea,#future-ai-panel input[type=file]{box-sizing:border-box;width:100%;padding:9px;border:1px solid #405675;border-radius:8px;background:#0b1220;color:#f8fafc}
#future-ai-panel textarea{min-height:130px;resize:vertical}
#future-ai-panel .future-ai-actions{display:flex;gap:8px;margin-top:12px}
#future-ai-panel button{border:1px solid #405675;border-radius:8px;padding:9px 12px;color:#fff;background:#1e3a5f;cursor:pointer}
#future-ai-panel button[type=submit]{background:#2563eb;border-color:#2563eb;flex:1;font-weight:700}
#future-ai-panel button:disabled{opacity:.55;cursor:wait}
#future-ai-status{min-height:20px;margin-top:10px;color:#93c5fd}
#future-ai-result{white-space:pre-wrap;overflow-wrap:anywhere;background:#0b1220;border:1px solid #293c58;border-radius:9px;padding:11px;min-height:50px;max-height:280px;overflow:auto;color:#e2e8f0}
#future-ai-disclaimer{font-size:11px;color:#9caec6;margin-top:8px}
@media(max-width:560px){#future-ai-launch{right:12px;bottom:12px}#future-ai-panel{right:10px;bottom:66px}}
`;
document.head.append(style);

const launch = document.createElement('button');
launch.id = 'future-ai-launch';
launch.type = 'button';
launch.textContent = '✦ FASHION DESIGN';
launch.setAttribute('aria-controls', 'future-ai-panel');
launch.setAttribute('aria-expanded', 'false');

const panel = document.createElement('section');
panel.id = 'future-ai-panel';
panel.hidden = true;
panel.setAttribute('role', 'dialog');
panel.setAttribute('aria-modal', 'false');
panel.setAttribute('aria-labelledby', 'future-ai-title');
panel.innerHTML = `
  <h2 id="future-ai-title">FUTURE BLAZER 3000 · Design Studio</h2>
  <p>Susun konsep desain dan catatan teknis. API key tetap berada di server.</p>
  <form id="future-ai-form">
    <label for="future-ai-module">Modul Desain</label>
    <select id="future-ai-module" name="module">${MODULES.map(([id,label]) => `<option value="${id}">${label}</option>`).join('')}</select>
    <label for="future-ai-prompt">Brief desain</label>
    <textarea id="future-ai-prompt" name="prompt" maxlength="4000" required>Buat konsep blazer futuristik FUTURE BLAZER 3000: tailoring arsitektural, asymmetric lapel, panel titanium silver, aksen electric blue, bahan teknis yang nyaman, detail modular yang dapat diproduksi, dan spesifikasi konstruksi yang perlu diverifikasi. Berikan tampilan depan, belakang, detail trim, palet warna HEX, serta checklist tech-pack.</textarea>
    <label for="future-ai-image">Referensi gambar (opsional, JPEG/PNG/WebP maks. 5 MB)</label>
    <input id="future-ai-image" name="image" type="file" accept="image/jpeg,image/png,image/webp">
    <div class="future-ai-actions">
      <button type="submit">Analisis / Buat Konsep</button>
      <button id="future-ai-close" type="button">Tutup</button>
    </div>
  </form>
  <div id="future-ai-status" role="status" aria-live="polite"></div>
  <pre id="future-ai-result">Hasil konsep desain akan tampil di sini.</pre>
  <div id="future-ai-disclaimer">Hasil konsep perlu diperiksa manusia. Output ini bukan pola DXF siap produksi atau validasi fitting fisik.</div>
`;

document.body.append(launch, panel);
const form = panel.querySelector('#future-ai-form');
const status = panel.querySelector('#future-ai-status');
const result = panel.querySelector('#future-ai-result');

function setOpen(open) {
  panel.hidden = !open;
  launch.setAttribute('aria-expanded', String(open));
  if (open) panel.querySelector('textarea').focus();
}
launch.addEventListener('click', () => setOpen(panel.hidden));
panel.querySelector('#future-ai-close').addEventListener('click', () => setOpen(false));
document.addEventListener('keydown', event => { if (event.key === 'Escape' && !panel.hidden) setOpen(false); });

async function encodeImage(file) {
  if (!file) return null;
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('Pilih gambar JPEG, PNG, atau WebP.');
  if (file.size > 5 * 1024 * 1024) throw new Error('Ukuran gambar maksimal 5 MB.');
  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Gagal membaca gambar.'));
    reader.readAsDataURL(file);
  });
  return { mimeType: file.type, data: dataUrl.split(',')[1] || '' };
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  const submit = form.querySelector('button[type=submit]');
  submit.disabled = true;
  status.textContent = 'Menghubungi layanan desain…';
  result.textContent = '';
  try {
    const image = await encodeImage(panel.querySelector('#future-ai-image').files[0]);
    const moduleId = panel.querySelector('#future-ai-module').value;
    const prompt = panel.querySelector('#future-ai-prompt').value.trim();
    const response = await fetch(`/api/fashion-ai/${encodeURIComponent(moduleId)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, image })
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || `Permintaan gagal (HTTP ${response.status}).`);
    result.textContent = payload.result || 'Tidak ada hasil teks.';
    status.textContent = `Selesai · ${payload.provider || 'Studio'} · ${payload.model || ''}`;
  } catch (error) {
    status.textContent = 'Permintaan belum berhasil.';
    result.textContent = error.message || 'Terjadi kesalahan.';
  } finally {
    submit.disabled = false;
  }
});
