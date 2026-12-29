// Keep recordings short enough that transcription finishes inside Vercel Hobby's 60s function limit.
export const VOICE_SECONDS = 30;
const rate = 16000;
const headerLength = 44;

// Limit the endpoint to the exact mono PCM format produced below.
export function validVoiceWav(bytes: ArrayBuffer) {
  if (bytes.byteLength <= headerLength || bytes.byteLength > rate * 2 * VOICE_SECONDS + headerLength || bytes.byteLength % 2) return false;
  const view = new DataView(bytes);
  const tag = (offset: number) => String.fromCharCode(...new Uint8Array(bytes, offset, 4));
  return tag(0) === "RIFF" && view.getUint32(4, true) === bytes.byteLength - 8 &&
    tag(8) === "WAVE" && tag(12) === "fmt " && view.getUint32(16, true) === 16 &&
    view.getUint16(20, true) === 1 && view.getUint16(22, true) === 1 &&
    view.getUint32(24, true) === rate && view.getUint32(28, true) === rate * 2 &&
    view.getUint16(32, true) === 2 && view.getUint16(34, true) === 16 &&
    tag(36) === "data" && view.getUint32(40, true) === bytes.byteLength - headerLength;
}

export async function voiceWav(recording: Blob) {
  // decodeAudioData resamples the browser's native recording to the context rate.
  const context = new OfflineAudioContext(1, 1, rate);
  const audio = await context.decodeAudioData(await recording.arrayBuffer());
  const samples = audio.getChannelData(0).subarray(0, rate * VOICE_SECONDS);
  const bytes = new ArrayBuffer(headerLength + samples.length * 2);
  const view = new DataView(bytes);
  function tag(offset: number, value: string) {
    new Uint8Array(bytes, offset, value.length).set(new TextEncoder().encode(value));
  }
  tag(0, "RIFF");
  view.setUint32(4, bytes.byteLength - 8, true);
  tag(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  tag(36, "data");
  view.setUint32(40, samples.length * 2, true);
  let voiced = 0;
  for (const [i, sample] of samples.entries()) {
    if (Math.abs(sample) > 0.003) voiced++;
    view.setInt16(headerLength + i * 2, Math.max(-1, Math.min(1, sample)) * 32767, true);
  }
  return voiced < 800 ? null : new Blob([bytes], { type: "audio/wav" });
}
