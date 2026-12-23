// Sounds made on the spot, so no audio has to be committed.

/** A WAV file that rises from silence. */
export function tone(seconds = 1, frequency = 220): Buffer {
  const rate = 8000;
  const count = rate * seconds;
  const samples = Buffer.alloc(count * 2);
  for (let index = 0; index < count; index += 1) {
    const loudness = (index / count) * (0.6 + 0.4 * Math.sin(index / 900));
    samples.writeInt16LE(Math.round(Math.sin((2 * Math.PI * frequency * index) / rate) * 32_000 * loudness), index * 2);
  }
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + samples.length, 4);
  header.write("WAVEfmt ", 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(rate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(samples.length, 40);
  return Buffer.concat([header, samples]);
}

/** A silent MP3: valid frames of 26 milliseconds, each a header followed by zeros. */
export function silence(seconds = 1): Buffer {
  const frame = Buffer.alloc(417);
  Buffer.from([0xff, 0xfb, 0x90, 0x00]).copy(frame);
  return Buffer.concat(Array.from({ length: Math.ceil(seconds * 38.3) }, () => frame));
}
