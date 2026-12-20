import test from 'node:test';
import assert from 'node:assert/strict';
import { PCM_RATE, PCM_MIN_FRAMES, PCM_MAX_FRAMES, PCM_MAX_BYTES, PCM_TYPE,
  encodeCanonicalVoice, inspectCanonicalVoice, decodeCanonicalVoice,
  canonicalVoiceFromBuffer } from '../installed-social/installed-ui/voice-canonical.mjs';

const example = () => {
  const s = new Float32Array(PCM_RATE);
  for (let i = 0; i < s.length; i++) s[i] = .4 * Math.sin(2 * Math.PI * 440 * i / PCM_RATE);
  s.set([-1, 1, 0, -2, 2]);
  return s;
};

test('canonical speech round trip is deterministic, mono and bounded by sample count', () => {
  const samples = example();
  const bytes = encodeCanonicalVoice(samples);
  assert.deepEqual(bytes, encodeCanonicalVoice(samples));
  const info = inspectCanonicalVoice(bytes, PCM_TYPE);
  assert.deepEqual(info, { mediaType: PCM_TYPE, frames: PCM_RATE, sampleRate: PCM_RATE,
    channels: 1, byteLength: 44 + 2 * PCM_RATE, durationMs: 1000 });
  const decoded = decodeCanonicalVoice(bytes).samples;
  assert.deepEqual(Array.from(decoded.slice(0, 5)), [-1, 1, 0, -1, 1]);
  for (let i = 5; i < samples.length; i++) assert.ok(Math.abs(decoded[i] - samples[i]) < 1 / 32767);
});

test('every canonical header field must agree with the exact bytes', () => {
  const bytes = encodeCanonicalVoice(example());
  for (let at = 0; at < 44; at++) {
    const malformed = bytes.slice(); malformed[at] ^= 1;
    assert.equal(inspectCanonicalVoice(malformed), null, `mutated header byte ${at}`);
  }
  for (const wrong of ['audio/webm', 'audio/mp4', 'audio/wav;codecs=1', 'image/png', ''])
    assert.equal(inspectCanonicalVoice(bytes, wrong), null);
  assert.equal(inspectCanonicalVoice(bytes.subarray(0, bytes.length - 1)), null);
  const trailing = new Uint8Array(bytes.length + 2); trailing.set(bytes);
  assert.equal(inspectCanonicalVoice(trailing), null);
  assert.throws(() => decodeCanonicalVoice(trailing), /Invalid canonical/);
  const padded = new Uint8Array(bytes.length + 8); padded.set(bytes, 4);
  assert.deepEqual(inspectCanonicalVoice(padded.subarray(4, 4 + bytes.length)), inspectCanonicalVoice(bytes));
});

test('minimum and maximum decoded durations come from real frames', () => {
  const short = inspectCanonicalVoice(encodeCanonicalVoice(new Float32Array(PCM_MIN_FRAMES)));
  assert.equal(short.durationMs, 250);
  const max = encodeCanonicalVoice(new Float32Array(PCM_MAX_FRAMES));
  assert.equal(max.length, PCM_MAX_BYTES);
  assert.ok(max.length < 2 * 1024 * 1024);
  assert.equal(inspectCanonicalVoice(max).durationMs, 60750);
  assert.throws(() => encodeCanonicalVoice(new Float32Array(PCM_MIN_FRAMES - 1)), RangeError);
  assert.throws(() => encodeCanonicalVoice(new Float32Array(PCM_MAX_FRAMES + 1)), RangeError);
  const invalid = new Float32Array(PCM_MIN_FRAMES); invalid[2] = NaN;
  assert.throws(() => encodeCanonicalVoice(invalid), TypeError);
  const longer = new Uint8Array(max.length + 2); longer.set(max);
  const view = new DataView(longer.buffer); view.setUint32(4, longer.length - 8, true); view.setUint32(40, longer.length - 44, true);
  assert.equal(inspectCanonicalVoice(longer), null);
});

test('existing decoded recording is resampled to the exact bounded canonical format', async () => {
  const input = { length: 48000, sampleRate: 48000, numberOfChannels: 2, getChannelData() {} };
  const output = { length: PCM_RATE, sampleRate: PCM_RATE, numberOfChannels: 1, getChannelData: () => example() };
  const events = [];
  class OfflineContext {
    constructor(...args) { assert.deepEqual(args, [1, PCM_RATE, PCM_RATE]); this.destination = {}; }
    createBufferSource() {
      const ctx = this;
      return { connect(dest) { assert.equal(dest, ctx.destination); events.push('connect'); },
        start(at) { assert.equal(at, 0); assert.equal(this.buffer, input); events.push('start'); } };
    }
    async startRendering() { events.push('render'); return output; }
  }
  const bytes = await canonicalVoiceFromBuffer(input, OfflineContext);
  assert.deepEqual(events, ['connect', 'start', 'render']);
  assert.equal(inspectCanonicalVoice(bytes).durationMs, 1000);
  await assert.rejects(canonicalVoiceFromBuffer({ ...input, length: 48000 * 61 }, OfflineContext), RangeError);
  await assert.rejects(canonicalVoiceFromBuffer({ ...input, numberOfChannels: 3 }, OfflineContext), TypeError);
});

