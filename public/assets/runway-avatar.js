import { streamTo, AvatarEvent } from 'https://esm.sh/@runwayml/avatars@0.17.0?bundle';

export function initRunwayAvatar() {
  const status = document.getElementById('runway-avatar-status');
  const stage = document.getElementById('runway-avatar-stage');
  const placeholder = document.getElementById('runway-avatar-placeholder');
  const startButton = document.getElementById('runway-avatar-start');
  const micButton = document.getElementById('runway-avatar-mic');
  const endButton = document.getElementById('runway-avatar-end');

  if (!status || !stage || !startButton || !micButton || !endButton) return;

  let session = null;
  let connecting = false;

  const setStatus = (message) => { status.textContent = message; };
  const setIdle = () => {
    session = null;
    connecting = false;
    startButton.disabled = false;
    micButton.disabled = true;
    endButton.disabled = true;
    micButton.textContent = 'Aktifkan mic';
    stage.replaceChildren();
    const note = document.createElement('span');
    note.textContent = 'Avatar belum dimulai';
    stage.append(note);
  };

  fetch('/api/avatar/status', { headers: { Accept: 'application/json' } })
    .then(async (response) => {
      const data = await response.json();
      if (!response.ok || !data.configured) {
        setStatus('Belum dikonfigurasi');
        startButton.disabled = true;
        return;
      }
      setStatus(`Siap · ${data.presetId}`);
      startButton.disabled = false;
    })
    .catch(() => {
      setStatus('Status layanan tidak tersedia');
      startButton.disabled = true;
    });

  startButton.addEventListener('click', async () => {
    if (session || connecting) return;
    connecting = true;
    startButton.disabled = true;
    setStatus('Menyiapkan avatar…');
    if (placeholder?.isConnected) placeholder.textContent = 'Menghubungkan…';

    try {
      const response = await fetch('/api/avatar/connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: '{}'
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Gagal membuat sesi avatar.');

      if (placeholder?.isConnected) placeholder.remove();
      session = await streamTo({
        credentials: {
          sessionId: data.sessionId,
          serverUrl: data.serverUrl,
          token: data.token,
          roomName: data.roomName
        },
        target: stage
      });

      session.on(AvatarEvent.StateChanged, (nextState) => {
        setStatus(nextState === 'active' ? 'Terhubung' : `Status: ${nextState}`);
        if (nextState === 'ended' || nextState === 'error') setIdle();
      });
      session.on(AvatarEvent.Error, (error) => {
        console.error('[runway-avatar] session error:', error?.message || 'unknown');
        setStatus('Koneksi avatar bermasalah');
      });

      micButton.disabled = false;
      endButton.disabled = false;
      setStatus('Mengaktifkan mikrofon…');
      try {
        await session.mic.enable();
        micButton.textContent = 'Matikan mic';
        setStatus('Terhubung · mikrofon aktif');
      } catch {
        micButton.textContent = 'Aktifkan mic';
        setStatus('Avatar terhubung · izin mikrofon belum diberikan');
      }
    } catch (error) {
      console.error('[runway-avatar] connect failed:', error?.message || 'unknown');
      setStatus(error?.message || 'Gagal menghubungkan avatar');
      setIdle();
    } finally {
      connecting = false;
      if (session) startButton.disabled = true;
    }
  });

  micButton.addEventListener('click', async () => {
    if (!session) return;
    try {
      await session.mic.toggle();
      micButton.textContent = session.mic.isEnabled ? 'Matikan mic' : 'Aktifkan mic';
      setStatus(session.mic.isEnabled ? 'Terhubung · mikrofon aktif' : 'Terhubung · mikrofon nonaktif');
    } catch {
      setStatus('Tidak dapat mengubah status mikrofon');
    }
  });

  endButton.addEventListener('click', async () => {
    if (!session) return;
    endButton.disabled = true;
    setStatus('Mengakhiri sesi…');
    try { await session.end(); } catch { /* cleanup continues below */ }
    setIdle();
    setStatus('Sesi berakhir');
  });
}
