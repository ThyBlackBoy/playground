// Built-in 10-Second WebM Stunt Clip Recorder (Shift+R) for instant TikTok/X sharing.

export function createClipRecorder({ canvas, onToast }) {
  let recorder = null;
  let chunks = [];
  let stopTimer = null;

  function stop() {
    if (stopTimer) { clearTimeout(stopTimer); stopTimer = null; }
    if (recorder && recorder.state !== 'inactive') {
      try { recorder.stop(); } catch {}
    }
  }

  function start(durationMs = 10000) {
    if (!canvas || typeof MediaRecorder === 'undefined' || typeof canvas.captureStream !== 'function') {
      onToast?.('Clip recording is not supported in this browser.');
      return;
    }
    if (recorder && recorder.state === 'recording') {
      stop();
      return;
    }
    try {
      const stream = canvas.captureStream(30);
      const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm';
      chunks = [];
      recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 4_500_000 });
      recorder.ondataavailable = (ev) => { if (ev.data && ev.data.size > 0) chunks.push(ev.data); };
      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `great-wide-naija-clip-${Date.now()}.webm`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
        onToast?.('🎬 10s WebM stunt clip saved! Ready for TikTok & X!', 4.0);
      };
      recorder.start();
      onToast?.('🔴 Recording 10s clip... (Press Shift+R again to stop early)', 3.0);
      stopTimer = setTimeout(stop, durationMs);
    } catch {
      onToast?.('Could not start clip recorder on this GPU.');
    }
  }

  const onKeyDown = (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (e.code === 'KeyR' && e.shiftKey) start(10000);
  };
  if (typeof window !== 'undefined') window.addEventListener('keydown', onKeyDown);

  return {
    start,
    stop,
    dispose() {
      stop();
      if (typeof window !== 'undefined') window.removeEventListener('keydown', onKeyDown);
    }
  };
}
