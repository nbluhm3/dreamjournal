// Records your voice, and turns recordings into text on this device.
const KINDS = ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'];

export async function record({ onTime, onSoFar }) {
  const mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  const type = KINDS.find(k => MediaRecorder.isTypeSupported(k));
  const recorder = new MediaRecorder(mic, { ...(type && { mimeType: type }), audioBitsPerSecond: 48000 });
  const parts = [], began = Date.now(), seconds = () => Math.round((Date.now() - began) / 1000);
  const blob = () => new Blob(parts, { type: (recorder.mimeType || type || 'audio/mp4').split(';')[0] });
  let lock; navigator.wakeLock?.request('screen').then(l => lock = l, () => {});   // keep the screen on
  const clock = setInterval(() => onTime(seconds()), 500);
  const ended = new Promise(done => recorder.onstop = () => {
    clearInterval(clock); mic.getTracks().forEach(t => t.stop()); lock?.release().catch(() => {});
    done({ blob: blob(), seconds: seconds() });
  });
  recorder.ondataavailable = e => { if (e.data.size) { parts.push(e.data); if (recorder.state === 'recording') onSoFar(blob()); } };
  recorder.start(5000);   // hand over what we have every 5 seconds, in case the phone dies
  return { ended, stop() { if (recorder.state !== 'inactive') recorder.stop(); return ended; } };
}

let worker, count = 0, queue = Promise.resolve();
export function transcribe(blob, model, onProgress) {
  const job = queue.then(() => work(blob, model, onProgress));
  queue = job.catch(() => {});
  return job;
}
async function work(blob, model, onProgress) {
  const sound = await new OfflineAudioContext(1, 1, 16000).decodeAudioData(await blob.arrayBuffer());
  const samples = new Float32Array(sound.length);
  for (let c = 0; c < sound.numberOfChannels; c++) sound.getChannelData(c).forEach((v, i) => samples[i] += v / sound.numberOfChannels);
  worker ||= new Worker('transcriber.js', { type: 'module' });
  const w = worker, id = ++count;
  return new Promise((done, fail) => {
    const finish = () => { w.removeEventListener('message', hear); w.removeEventListener('error', broke); };
    const broke = e => { finish(); w.terminate(); worker = null; fail(new Error(e.message || 'The transcriber did not start')); };
    const hear = ({ data }) => {
      if (data.id !== id) return;
      if (data.progress) return onProgress(data.progress);
      if (data.error) return broke({ message: data.error });
      finish(); done(data.text);
    };
    w.addEventListener('message', hear); w.addEventListener('error', broke);
    w.postMessage({ id, samples, model }, [samples.buffer]);
  });
}
