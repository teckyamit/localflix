# Playback Compatibility

LocalFlix uses Chromium's native HTML5 `<video>` element inside Electron `45.8.2` backed by a loopback HTTP `206` range server, plus an on-demand bundled **FFmpeg** / **FFprobe** compatibility fallback (`src/main/services/compat-stream.service.ts` and `src/shared/media-compatibility.ts`).

## Playback Modes

| Mode | When Used | Processing |
| --- | --- | --- |
| **Direct (`direct`)** | Container, video codec, and selected audio codec are natively supported by Chromium | Zero FFmpeg overhead; HTTP `206` byte-range streaming |
| **Audio-Only Compatibility (`remux`)** | Video stream is Chromium-compatible (e.g., H.264 / supported HEVC) but audio is unsupported (`AC3`, `E-AC3`, `DTS`, etc.) or user selected a non-primary audio track | Lossless video stream copy (`-c:v copy`, `-tag:v hvc1` for HEVC) + stereo AAC-LC `48 kHz` / `192 kbps` audio transcode to fragmented MP4 |
| **Full Compatibility (`transcode`)** | Legacy container/codec (e.g., `AVI` MPEG-4 Part 2, `FLV`, `WMV`, `MPG`/`MPEG`, or 10-bit H.264 Hi10P) | Fragmented MP4 video + audio transcode with seek offset support |

## Verified Test Fixtures

Automated compatibility checks (`scripts/compat-check.cjs`) verify playback and seeking on synthetic fixtures:

- `mpeg4_part2.avi` (`mpeg4`, transcode)
- `flash_video.flv` (`flv1`, transcode)
- `windows_media.wmv` (`wmv2`, transcode)
- `mpeg1.mpg` (`mpeg1video`, transcode)
- `mpeg2.mpeg` (`mpeg2video`, transcode)
- `h264_ts.ts` (`h264`, remux with `aac_adtstoasc`)
- Corrupt input fails gracefully without crashing the app

## Multi-Audio Track Selection

Because `HTMLVideoElement.audioTracks` is unavailable in Electron `45.8.2`, LocalFlix probes audio streams with FFprobe and surfaces track labels in the player's **Audio** menu. Switching tracks preserves playback position, speed, volume, mute, and play/pause state. Returning to the primary natively supported track switches back to zero-FFmpeg direct streaming.

## Performance & Resource Safeguards

- Compact FFprobe JSON cached lazily in bounded `compat-probe-cache.json` (`300` entries, schema/runtime tagged).
- Fragmented MP4 output tuned with `-frag_duration 500000 -flush_packets 1` for fast startup and seeking.
- Maximum `1` active FFmpeg compatibility stream child at a time; background thumbnail concurrency pauses/coordinates during compatibility playback.
- Exiting the player, switching profiles, or quitting LocalFlix terminates active FFmpeg/FFprobe children cleanly.

## Known Limitations

- Files containing no audio stream display `"This video has no audio track."` rather than attempting transcoding.
- Not every exotic codec, HDR tone-mapping pipeline, or embedded bitmap subtitle format is supported.
- Software transcoding CPU usage scales with source resolution and bitrate on low-power CPUs.
