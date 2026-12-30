'use strict';
const fs = require('node:fs'),
  path = require('node:path');
const cp = require('node:child_process'),
  assert = require('node:assert/strict');
const s = require('./qa-session.cjs');
const { api } = s;
const specs = [
  ['AAC.mp4', 'libx264', 'aac'],
  ['MP3.avi', 'mpeg4', 'libmp3lame'],
  ['AC3.mkv', 'libx264', 'ac3'],
  ['EAC3.mkv', 'libx264', 'eac3'],
  ['DTS.mkv', 'libx264', 'dca'],
  ['Opus.webm', 'libvpx-vp9', 'libopus'],
  ['HEVC.mkv', 'libx265', 'aac'],
  ['Dual.mkv', 'libx264', 'aac'],
];
s.run(async () => {
  fs.mkdirSync(s.media);
  for (const [name, v, a] of specs) {
    const dual = name === 'Dual.mkv';
    cp.execFileSync(
      s.ffmpeg,
      [
        '-nostdin',
        '-v',
        'error',
        '-f',
        'lavfi',
        '-i',
        'testsrc2=size=256x144:rate=12',
        '-f',
        'lavfi',
        '-i',
        'sine=frequency=420:sample_rate=48000',
        ...(dual
          ? [
              '-f',
              'lavfi',
              '-i',
              'sine=frequency=840:sample_rate=48000',
              '-map',
              '0:v',
              '-map',
              '1:a',
              '-map',
              '2:a',
            ]
          : []),
        '-threads',
        '1',
        '-t',
        '12',
        '-c:v',
        v,
        ...(v === 'libx265'
          ? ['-x265-params', 'pools=1:log-level=error', '-preset', 'ultrafast']
          : []),
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        a,
        ...(a === 'dca' ? ['-strict', '-2'] : []),
        path.join(s.media, name),
      ],
      { windowsHide: true, timeout: 60000 }
    );
  }
  await s.launch();
  const p = s.page;
  const w = await s.electronApp.browserWindow(p);
  await w.evaluate((win) => win.webContents.setAudioMuted(true));
  await api('updateSettings', {
    dontShowQuickStart: true,
    closeAction: 'exit',
    onboardingCompleted: true,
  });
  await p
    .getByText('Entertainment', { exact: true })
    .first()
    .evaluate((b) => b.click());
  await p.locator('aside').waitFor({ timeout: 20000 });
  const f = await s.choose(s.media);
  await api('toggleFolderWatcher', f.id, false);
  const start = Date.now();
  const result = await api('scanFolder', s.media);
  console.log('Scan', result.count, Date.now() - start);
  const videos = await api('getLibrary');
  const failures = [];
  for (const [name] of specs) {
    const item = videos.find((v) => v.filePath === path.join(s.media, name));
    for (const index of name === 'Dual.mkv' ? [0, 1] : [0])
      try {
        assert(item, 'File not indexed');
        const data = await p.evaluate(
          async ({ id, index }) => {
            const t = performance.now(),
              plan = await window.api.probePlayback(id, { audioIndex: index });
            if (!plan || plan.selectedAudioIndex !== index)
              throw Error('Track or playback plan missing');
            const compat = plan.mode !== 'direct';
            const video = document.createElement('video');
            video.crossOrigin = 'anonymous';
            video.src = window.api.streamUrl(id, {
              compat,
              audioIndex: index,
              start: compat ? 2 : 0,
            });
            const stop = new AbortController();
            let context, stream;
            try {
              await Promise.race([
                video.play(),
                new Promise((_, reject) => {
                  const timer = setTimeout(() => reject(Error('startup timeout')), 30000);
                  stop.signal.onabort = () => clearTimeout(timer);
                }),
              ]);
              const startup = performance.now() - t;
              if (!compat) video.currentTime = 2;
              stream = video.captureStream();
              context = new AudioContext();
              await context.resume();
              const src = context.createMediaStreamSource(stream),
                a = context.createAnalyser();
              src.connect(a);
              // The loudest initial buffer can be part silence after a seek.
              // Require sustained output and measure several whole windows.
              const x = new Float32Array(a.fftSize);
              const estimates = [];
              let peak = 0;
              for (let i = 0; i < 35; i++) {
                await new Promise((r) => setTimeout(r, 100));
                if (video.seeking || video.currentTime < (compat ? 0.4 : 2.4)) continue;
                a.getFloatTimeDomainData(x);
                const amplitude = Math.max(...x);
                if (amplitude < 0.002) continue;
                peak = Math.max(peak, amplitude);
                let crossings = 0;
                for (let j = 1; j < x.length; j++) if (x[j - 1] < 0 && x[j] >= 0) crossings++;
                estimates.push((crossings * context.sampleRate) / x.length);
                if (estimates.length === 5) break;
              }
              if (estimates.length !== 5) throw Error('Insufficient sustained audio');
              const hz = estimates.sort((a, b) => a - b)[2];
              return {
                estimates,
                mode: plan.mode,
                tracks: plan.audioStreams.length,
                peak,
                hz,
                startup: Math.round(startup),
                width: video.videoWidth,
                at: video.currentTime + (compat ? 2 : 0),
              };
            } finally {
              stop.abort();
              if (stream) stream.getTracks().forEach((t) => t.stop());
              if (context) await context.close();
              video.pause();
              video.removeAttribute('src');
              video.load();
              await window.api.stopCompatStream();
            }
          },
          { id: item.id, index }
        );
        console.log('DECODE', name, index, JSON.stringify(data));
        assert(data.width === 256 && data.at > 2 && data.peak > 0.001);
        assert(Math.abs(data.hz - (index ? 840 : 420)) < 80, 'Unexpected audio frequency');
      } catch (e) {
        failures.push([name, index, String(e)]);
      }
  }
  console.log('Codec failures', failures);
  assert.deepEqual(failures, []);
});
