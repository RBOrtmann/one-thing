import { waveformLength } from "@one-thing/api/contract";

// Decoding needs about ten times the size of a compressed file in memory, so skip the largest ones.
const compressedLimit = 40_000_000;

/** The loudness of a sound from start to end, from 0 to 100, or null if this browser can't decode it. */
export async function measureWaveform(
  file: { readonly name: string; readonly size: number },
  read: () => Promise<ArrayBuffer | null>,
): Promise<number[] | null> {
  if (!/\.wav$/i.test(file.name) && file.size > compressedLimit) return null;
  try {
    const content = await read();
    if (content === null) return null;
    const sound = await new OfflineAudioContext(1, 1, 44_100).decodeAudioData(content);
    return summarize(sound.getChannelData(0));
  } catch {
    return null;
  }
}

export function summarize(samples: Float32Array): number[] {
  const levels = Array.from({ length: waveformLength }, (_, index) => {
    const start = Math.floor((index * samples.length) / waveformLength);
    const end = Math.floor(((index + 1) * samples.length) / waveformLength);
    let sum = 0;
    for (const sample of samples.subarray(start, end)) sum += sample * sample;
    return end > start ? Math.sqrt(sum / (end - start)) : 0;
  });
  const loudest = Math.max(...levels);
  return levels.map((level) => (loudest === 0 ? 0 : Math.round((level / loudest) * 100)));
}
