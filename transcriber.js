// Runs apart from the page so the app stays responsive while it works.
// Uses Whisper, a free speech-to-text model. The first use downloads it; after that it is kept.
import { pipeline } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js';

let loaded, name;
self.onmessage = async ({ data: { id, samples, model } }) => {
  try {
    if (name !== model) {
      const files = {};
      loaded = await pipeline('automatic-speech-recognition', 'onnx-community/whisper-' + model, {
        dtype: 'q8', device: 'wasm',
        progress_callback: p => {
          if (p.status !== 'progress' || !p.file?.endsWith('.onnx')) return;
          files[p.file] = p.loaded;
          postMessage({ id, progress: `Getting the speech tool ready, first time only (${Math.round(Object.values(files).reduce((a, b) => a + b) / 1e6)} MB so far)…` });
        }
      });
      name = model;
    }
    postMessage({ id, progress: 'Turning your voice into text…' });
    const out = await loaded(samples, { chunk_length_s: 30, stride_length_s: 5 });
    // Whisper writes things like [BLANK_AUDIO] or (sighs) for silence and noises
    postMessage({ id, text: out.text.replace(/\[[^\]]*\]|\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim() });
  } catch (e) { postMessage({ id, error: String(e?.message || e) }); }
};
