// Video files. Uses Mediabunny (MPL-2.0, in lib/) on top of the phone's own video tools. Nothing leaves the phone.
const Video = (() => {
  const B = Mediabunny; let sound;

  // Collects the finished file as Blobs, so a long video never sits in memory whole.
  class Parts {
    list = []; end = 0;
    async write({ data, position }) {
      if (position > this.end) await this.write({ data: new Uint8Array(position - this.end), position: this.end });
      const inside = Math.min(data.length, this.end - position);
      if (inside > 0) for (const p of this.list) {
        const from = Math.max(position, p.at), to = Math.min(position + inside, p.at + p.blob.size);
        if (from >= to) continue;
        const buf = new Uint8Array(await p.blob.arrayBuffer());
        buf.set(data.subarray(from - position, to - position), from - p.at);
        p.blob = new Blob([buf]);
      }
      if (inside < data.length) {
        const blob = new Blob([data.subarray(Math.max(0, inside))]);
        this.list.push({ at: this.end, blob }); this.end += blob.size;
      }
    }
    blob = type => new Blob(this.list.map(p => p.blob), { type });
  }

  async function convert(blob, video, onProgress, signal) {
    if (!sound) { sound = true; try { if (!await B.canEncodeAudio('aac', { numberOfChannels: 1, sampleRate: 48000 })) MediabunnyAacEncoder.registerAacEncoder(); } catch (e) { console.warn(e); } }
    const out = new Parts(), input = new B.Input({ formats: B.ALL_FORMATS, source: new B.BlobSource(blob) });
    try {
      const output = new B.Output({ format: new B.Mp4OutputFormat({ fastStart: false }), target: new B.StreamTarget(new WritableStream({ write: c => out.write(c) }), { chunked: true, chunkSize: 4 * 2 ** 20 }) });
      const job = await B.Conversion.init({ input, output, video, audio: { codec: 'aac' }, showWarnings: false });
      if (!job.isValid || !job.utilizedTracks.some(t => t.type === 'video')) throw Object.assign(Error('no video'), { code: 'undecodable' });
      job.onProgress = onProgress; signal?.addEventListener('abort', () => job.cancel());
      await job.execute();
      return out.blob('video/mp4');
    } finally { input.dispose(); }
  }
  const even = n => Math.max(2, Math.round(n / 2) * 2);

  // Rewrites a fresh recording as an ordinary MP4 that Photos accepts. If that fails, the recording itself is kept.
  async function tidy(blob) { try { return await convert(blob, { codec: 'avc', quality: new Mediabunny.Quality({ bitrate: 12e6 }) }); } catch (e) { console.warn('Kept the original recording:', e); return blob; } }

  // Runs every frame of a file through the film. size: [w, h] of the result.
  const develop = (blob, lab, [w, h], crop, onProgress, signal) => convert(blob, {
    codec: 'avc', quality: new B.Quality({ bitrate: Math.max(4e6, w * h * 6) }), forceTranscode: true, allowTransformationMetadata: false, processedWidth: w, processedHeight: h,
    process: s => { const f = s.toCanvasImageSource(); lab.draw(f, w, h, { crop, seed: Math.floor(s.timestamp * 15) % 61 / 61 }); return lab.canvas; },
  }, onProgress, signal);
  return { tidy, develop, even };
})();
