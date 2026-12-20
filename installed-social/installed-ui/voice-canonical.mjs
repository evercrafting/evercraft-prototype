// Canonical, bounded speech interchange for the existing recorder; no compressed
// container, external decoder, metadata chunk, or caller-supplied duration.
// Keep the format and bounds identical in the browser and trusted writer.
export const PCM_RATE = 16000;
export const PCM_MIN_FRAMES = PCM_RATE / 4;
export const PCM_MAX_FRAMES = PCM_RATE * 60.75;
export const PCM_HEADER_BYTES = 44;
export const PCM_MAX_BYTES = PCM_HEADER_BYTES + 2 * PCM_MAX_FRAMES;
export const PCM_TYPE = 'audio/wav';

const ascii = (bytes, at, value) => {
  for (let i = 0; i < value.length; i++) if (bytes[at + i] !== value.charCodeAt(i)) return false;
  return true;
};
const putAscii = (bytes, at, value) => {
  for (let i = 0; i < value.length; i++) bytes[at + i] = value.charCodeAt(i);
};

// The only admitted form is one exact RIFF/WAVE PCM header and an even-length
// stream of signed 16-bit mono samples. Every possible such sample is a valid
// decoded PCM value. No parser walks attacker-controlled chunk sizes, codecs,
// rates, channel counts, metadata, padding, or trailing bytes.
export function inspectCanonicalVoice(bytes, declaredType = PCM_TYPE) {
  if (!(bytes instanceof Uint8Array) || declaredType !== PCM_TYPE ||
      bytes.byteLength < PCM_HEADER_BYTES + 2 * PCM_MIN_FRAMES ||
      bytes.byteLength > PCM_MAX_BYTES || (bytes.byteLength - PCM_HEADER_BYTES) % 2 !== 0) return null;
  if (!ascii(bytes, 0, 'RIFF') || !ascii(bytes, 8, 'WAVE') ||
      !ascii(bytes, 12, 'fmt ') || !ascii(bytes, 36, 'data')) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const dataBytes = bytes.byteLength - PCM_HEADER_BYTES;
  if (view.getUint32(4, true) !== bytes.byteLength - 8 ||
      view.getUint32(16, true) !== 16 || view.getUint16(20, true) !== 1 ||
      view.getUint16(22, true) !== 1 || view.getUint32(24, true) !== PCM_RATE ||
      view.getUint32(28, true) !== PCM_RATE * 2 || view.getUint16(32, true) !== 2 ||
      view.getUint16(34, true) !== 16 || view.getUint32(40, true) !== dataBytes) return null;
  const frames = dataBytes / 2;
  return Object.freeze({ mediaType: PCM_TYPE, frames, sampleRate: PCM_RATE, channels: 1,
    byteLength: bytes.byteLength, durationMs: Math.ceil(frames * 1000 / PCM_RATE) });
}

// Accept only already-resampled mono data, not a claimed length or duration.
// Quantization is deterministic, including the negative full-scale endpoint.
export function encodeCanonicalVoice(samples) {
  if (!(samples instanceof Float32Array) || samples.length < PCM_MIN_FRAMES ||
      samples.length > PCM_MAX_FRAMES) throw new RangeError('Voice duration is out of bounds');
  const bytes = new Uint8Array(PCM_HEADER_BYTES + samples.length * 2);
  const view = new DataView(bytes.buffer);
  putAscii(bytes, 0, 'RIFF'); view.setUint32(4, bytes.length - 8, true);
  putAscii(bytes, 8, 'WAVE'); putAscii(bytes, 12, 'fmt '); view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, PCM_RATE, true); view.setUint32(28, PCM_RATE * 2, true);
  view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  putAscii(bytes, 36, 'data'); view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const value = samples[i];
    if (!Number.isFinite(value)) throw new TypeError('Invalid voice sample');
    const clamped = Math.max(-1, Math.min(1, value));
    view.setInt16(PCM_HEADER_BYTES + i * 2,
      Math.round(clamped * (clamped < 0 ? 32768 : 32767)), true);
  }
  return bytes;
}

// Web Audio's offline resampler provides the band-limiting needed when the
// captured buffer is 44.1/48 kHz. The recorder remains unchanged; native
// compressed bytes are decoded locally, and never uploaded by this path.
// Use the exact encoded PCM for the send preview; no silent truncation.
export async function canonicalVoiceFromBuffer(buffer, OfflineContext = globalThis.OfflineAudioContext) {
  if (!buffer || !Number.isInteger(buffer.length) || buffer.length < 1 ||
      !Number.isFinite(buffer.sampleRate) || buffer.sampleRate < 8000 || buffer.sampleRate > 96000 ||
      ![1, 2].includes(buffer.numberOfChannels) || typeof buffer.getChannelData !== 'function' ||
      typeof OfflineContext !== 'function') throw new TypeError('Unsupported voice buffer');
  const frames = Math.round(buffer.length * PCM_RATE / buffer.sampleRate);
  if (frames < PCM_MIN_FRAMES || frames > PCM_MAX_FRAMES) throw new RangeError('Voice duration is out of bounds');
  if (buffer.numberOfChannels === 1 && buffer.sampleRate === PCM_RATE) {
    const samples = buffer.getChannelData(0);
    if (samples?.length !== frames) throw new Error('Voice buffer returned an unexpected shape');
    return encodeCanonicalVoice(samples);
  }
  const ctx = new OfflineContext(1, frames, PCM_RATE);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.connect(ctx.destination);
  source.start(0);
  const resampled = await ctx.startRendering();
  if (!resampled || resampled.numberOfChannels !== 1 || resampled.sampleRate !== PCM_RATE ||
      resampled.length !== frames) throw new Error('Voice resampler returned an unexpected shape');
  return encodeCanonicalVoice(resampled.getChannelData(0));
}

// Decode the exact validated samples without accepting an arbitrary WAV file
// or relying on a browser codec to interpret attacker-controlled headers.
export function decodeCanonicalVoice(bytes) {
  const info = inspectCanonicalVoice(bytes);
  if (!info) throw new TypeError('Invalid canonical voice data');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const samples = new Float32Array(info.frames);
  for (let i = 0; i < samples.length; i++) {
    const value = view.getInt16(PCM_HEADER_BYTES + i * 2, true);
    samples[i] = value / (value < 0 ? 32768 : 32767);
  }
  return { ...info, samples };
}


