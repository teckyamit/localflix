# LocalFlix 1.2.0 Windows test results

**RELEASE CANDIDATE — NOT YET VERIFIED FOR DISTRIBUTION**

## Scope and reproducibility

Use disposable Windows data directories only. Set `LOCALFLIX_RELEASE_DIR` to the verified package root. Run `npm test`, `npm run lint`, `npm run typecheck`, `npm run release:verify` and `npm run test:packaged` in the audited checkout. Current regression scripts in `scripts/production-*.cjs` require the unpacked Windows binary and local QA dependencies. Run them one at a time. The course checks that need a catalog must use a separate private QA copy. No operator should substitute the installed database.

The first baseline had two collection failures resolving the Node SQLite module. The corrected baseline ran 371 tests. Both final trees ran all **378 Vitest tests in 37 files**, 378 passed, zero failed, zero skipped. Lint ran with zero warnings allowed and both TypeScript checks passed. These totals refer only to Vitest. The additional Electron scripts, simulations and private checks below use separate evidence.

## Windows candidate scenarios

| Area | Result and limits |
| --- | --- |
| Fresh profiles | Both default workspaces initialized without videos, playlists or folders. Empty search and profile switching passed. Packaged startup ignored a test dev-server URL. |
| Local playback | Add folder, duplicate registration, range checks, metadata, thumbnails, playback, pause, progress after restart, close and missing-folder handling passed. |
| Isolation | Same-file isolation, notes, resources, bookmarks, preferences, search and restart passed. On the current interface, switching in both directions preserved separate catalogs while external renderer HTTP requests were blocked. No physical network disconnect was tested. |
| Player | Repeated forward and backward seeks from pause, K, arrows, mute, volume, 1.5× speed, A–B return, notes, Focus Mode, Audio Mode display, mini player and fullscreen round trip passed. The control fixture was silent. Audio signal was tested separately. |
| Queue | Manual previous and next, automatic advance, search history clearing and save on exit passed. A queued item survived an active scan without restarting. The saved position was 36.07 s in the exit case and 53.87 s in the packaged restart case. |
| Study | Nested folder and linked playlist checks, drag, move, save, cancel, reset, custom, learning and imported order, malformed metadata, imported auto-advance, resume after reorder, filter and 1,000-row import passed. Match review included manual restore, selection, filters, pagination and persistence. |
| Entertainment | The current UI displayed the generated movie, series and music in their respective categories. The song was absent from Movies and TV. TV and music filtering passed. Real episode handoff and restart used the separate guarded build. |
| Sidebar | Quick Playlists, creation, rename, cancel deletion, active row, View All, collapse and persistence, keyboard interaction, repeated motion, reversals and edge tests ran. Generated sets ranged from 10 to 1,000 items. Loaded frame pacing remains open. |
| Screens | 70 dashboard viewport and scale combinations and 11 additional viewport widths had no horizontal overflow in the measured states. A native window maximized, minimized, restored and resized. A requested 1366 width rounded to 1368 and the renderer agreed with the actual client width. Screen checks included visual inspection of TV and Music captures. |
| Audio and codecs | Nine post-seek track cases across eight generated files passed signal and frequency checks. Direct AAC in MP4, Opus in WebM, MP3 in AVI, AC-3, E-AC-3 and DTS in MKV, HEVC compatibility conversion and two distinct AAC tracks were exercised. The first HEVC sample included a partial buffer. The rerun used five consecutive windows and retained the original per-tone tolerance. |
| Other media | Generated AVI, FLV, WMV, MPEG-1 and MPEG-2 video and H.264 transport stream compatibility cases ran, including a corrupt-file case. Real files were tested separately. File extensions do not guarantee support. |
| Scan and repair | Unchanged and changed thumbnails, pause, resume, cancel and empty rescan passed. Simulated unplug and rename, attempted repair of a missing item, interrupted thumbnail creation, switch during scan, restart and rescan preserved paths, favorites, progress and playlist membership. |
| Database | Isolated lock, inaccessible and corrupt database, SQLite page limit and interrupted writer checks passed. Abrupt application exit after a committed preference retained database integrity, foreign keys and the saved volume on three immediate restarts. A second instance exited while the original was responsive. |
| Portable | Independent launch, metadata, thumbnail creation, playback and seeking passed with a temporary user-data path. |
| Personal media | Six of six samples passed source fingerprint, duration, decoded frame and signal checks. The rebuilt guarded preview passed progress, original embedded subtitles and the episode handoff and restart scenario. Its write restrictions were exercised. File metadata and the original database digest were unchanged. No matching exact-stem external sidecar was available. |
| Historical tools | Two older standalone runs failed. `switch-check.cjs` waited for `.lf-resume` and `catalog-check.cjs` waited for `.lf-row`. The current UI explicitly excludes that discontinued interface. Both scripts were preserved. Current checks exercised profile isolation, movie, TV and music selection, filtering, retention and recovery. Complete legacy assertion parity is outstanding. |

Interim automation failures also covered a stale scan selector, a last-lesson boundary, native size rounding, an incorrect assumption about which lesson came first and an auto-hidden speed menu. The reruns scoped the locator to the page, exercised Previous then Next, measured actual window dimensions, checked the actual queue order and moved the mouse to reveal controls. The original runtime behavior remained intact.

## What still needs verification

No clean install, upgrade, shortcut, uninstall, reinstall, different Windows user or physical display-scale test was performed. An interactive human pass is needed for subjective sound and sync, screen-reader and keyboard coverage, tooltip alignment, artwork and recommendation quality, all keyboard shortcuts, all playlist deletion outcomes and large-library scrolling. Full external subtitle handling, a hardware drive disconnect, power loss, true disk exhaustion, all compatibility cancellation and reuse cases, every old catalog migration and long-duration high-resolution or converted playback remain unverified. A clean security review of all native dependencies and licensing evidence is necessary before distribution.

## Endurance testing

The first run reached 1,020 s at minute 17. The next sample could no longer find the player. The disposable database indicated the file end, 3,720 seconds. FFprobe decoded all 11,160 source frames. Input was not recorded in this run, which overlapped other interactive automation. For the repeat, the test explicitly hid the main window after the delayed splash and recorded input, seeks, playback events and request errors. The original early stop remains unexplained. No change was made to production playback to force the result.

A repeat run of the packaged app played a 62-minute generated H.264 file for **60 full minutes** in a disposable profile. It decoded 10,805 frames with zero drops. The 61 once-per-minute samples all advanced. The only recorded playback event after observation began was the expected pause at shutdown. The live position at minute 60 was 3,600.22 s and the most recent save was 3,597.19 s. On exit the database held 3,600.26 s and passed integrity and foreign-key checks. The 240 × 136, 3 fps silent clip tests the clock and persistence. A long high-bitrate movie or transcode may behave differently.

In that run four Electron processes remained present at every sample. The initial combined working set was 615.4 MiB. Minutes 1–60 ranged from 442.9 to 582.4 MiB, median 462.4 MiB, ending at 463.5 MiB. Summed CPU averaged 6.5%, range 6.2–8.6%. Maximum sampled save lag was 3.1 s. Closing took 409 ms. No LocalFlix, FFmpeg or FFprobe process remained in the post-test check. The sample does not establish absence of leaks in other scenarios.
