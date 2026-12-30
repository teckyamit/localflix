# LocalFlix 1.2.0 • Windows x64 production audit

**RELEASE CANDIDATE — NOT YET VERIFIED FOR DISTRIBUTION**

## 1. Executive summary

**RED. Hold external distribution.** The installer and portable build are private evaluation artifacts. The separate clean-machine lifecycle and native redistribution review remain mandatory. Do not install over an existing library. No release tag, merge to main, hosted artifact or public GitHub Release was created.

## 2. Application architecture

Electron 45.8.3 embeds Node 24.24.0 and runs the React 18 UI in a sandbox. Vite compiles the TypeScript renderer, preload, main and worker bundles. Typed calls cross a context bridge to main-process controllers. Prisma 6.19.3 and SQLite persist per-profile data. A local HTTP service supports byte ranges. FFprobe identifies streams, FFmpeg handles compatibility and Sharp processes artwork. The Windows package uses electron-builder 24.13.3 with NSIS, ASAR and unpacked native libraries.

## 3. Repository and Git status

The original feature branch had no upstream. Its unpublished history contained machine-specific recovery identifiers and old local audit material. The existing [public feature branch](https://github.com/teckyamit/localflix/tree/fix/compact-sidebar-motion) diverged from it by 13 local-only and six remote-only commits before the checkpoint. No local nested source repository or thousands of pending project changes were found. Generated build trees were excluded. No evidence identifies which unrelated IDE root or earlier state produced the previous inflated count.

Work continued on the original branch, with an independent worktree based on the fetched compact-sidebar tip. Reviewed source changes went forward on both histories without replacing remote documentation, exposing private recovery material or publishing historical local commits. The published [checkpoint](https://github.com/teckyamit/localflix/commit/a73211c2c238473d4eacacf74ee01afcb557aabd) was verified. The Windows build was cut from [4a11e31](https://github.com/teckyamit/localflix/commit/4a11e31b8331680e1488aad15f6b9bb0b63f2b01). Later QA and documentation commits do not change the binary. Neither main nor release tags were changed. No release automation was found in the reviewed feature tree.

## 4. Backup verification

The private timestamped backup contains a full Git bundle, references, head, status, staged and unstaged binary patches, source including pending files, manifests, schemas, migrations, launchers, restore instructions and closed SQLite snapshots. The bundle verified and all 412 manifest entries were rehashed. Seven separate database snapshots passed integrity and foreign-key checks. Video files were read from their source locations without duplicating the library. Private QA logs, the progress journal, personal identifiers and recovery details remain outside the repository.

## 5. Security audit

| ID | Severity | Component and evidence | Correction and retest | Residual risk |
| --- | --- | --- | --- | --- |
| S1 | P1 | Generated Prisma client resolved build and dependency paths outside one another. A first private package contained both. | Normalize both roots and fallback paths. Reject a Windows profile path in the archive. Two regression tests and a new archive scan cover this. | Scan each target separately. |
| S2 | P2 | Development renderer URL came directly from the environment. | Bind Vite to IPv4 loopback and allow only the configured local origin. Packaged sessions ignore a supplied dev URL. | The local development server must still be trusted. |
| S3 | P1 | FFmpeg and FFprobe executables are older than subsequent upstream security fixes. | Verify bytes against installed packages and restrict local protocols. Keep external distribution on hold pending updated, traceable builds and codec retests. | A file being local does not make a decoder safe. |
| S4 | P2 | Toolchain advisories remain in the lockfile. | Non-forced isolated fix trial produced no dependency version changes. Upgraded Electron one patch and reran checks. | Major changes to bundling, testing and packaging need a dedicated migration. |

The main and splash windows use sandboxing, context isolation and disabled Node integration. The renderer has a bridge instead of arbitrary IPC. The main window denies popup creation and navigation, restricts permissions and retains web security. Packaged menus omit developer tools. Development and QA debugging are separate from normal startup. The HTML policy denies plugins and frames, restricts scripts to the application and admits loopback media. Inline styles and local development connection origins remain allowed. This review checks configuration and known flows and does not certify every IPC input or browser behavior.

The IPC wrapper verifies the owning window and main frame. Media streaming uses a random loopback prefix, origin checks, active-profile ownership, file validation and bounded ranges. A video identifier is converted to a validated watch URL for the existing user-triggered external action. No new URL extraction is present. Review followed the [Electron security checklist](https://www.electronjs.org/docs/latest/tutorial/security).

## 6. Dependency audit

The baseline npm graph reported 21 affected packages including four critical, eleven high and six moderate. The production-filtered graph reported four high entries involving Prisma CLI/configuration, deepmerge-ts and effect. These counts include transitive and meta-advisories. They are not counts of exploitable defects in the executable. None of the flagged package names appeared among the 95 package manifests identified in the final ASAR. That comparison is not a vulnerability scan of bundled JS, shared libraries, Chromium or native tools.

A dry, isolated non-forced lockfile correction left the versions unchanged. Electron moved from 45.8.2 to 45.8.3. The build uses a locked npm tree, local binaries and electron-builder 24.13.3. The build host uses Node 22.14.0, whereas the packaged Electron runtime reported Node 24.24.0. The CLI warned about the legacy Prisma package configuration and Vite's CJS API. Revisit those migrations and major upgrades to Vite, Vitest and electron-builder separately. npm also identified three extraneous optional platform packages on this host. A repeat npm audit was blocked by automatic approval review because a registry request could disclose dependency metadata. The only lockfile package version changed since the initial advisory report was Electron. No affected package node was upgraded. A fresh advisory check on the final tree remains outstanding. Desktop verification includes a CycloneDX lockfile inventory and a separate list derived from the packaged application.

## 7. Privacy audit

The release configuration includes the renderer bundle, main, preload, worker, icons, migrations, runtime SQL, Prisma, native media tools and production resources. A private scan compared shipped bytes with real catalog paths and identifiers without recording those values here. It also checked for database sidecars, media, logs, caches, developer launchers, source maps and local profiles. The first candidate failed and was superseded. No private database was sent to a service. No external binary analysis was used. The normal runtime does not require a web service for local playback. Intentional external links are separate from the offline paths tested. No packet-level telemetry audit was performed.

## 8. Database audit

The packaged application uses a per-user SQLite database and a runtime schema at version 3. The development database, temporary test profiles and guarded real-media preview have independent locations. Startup checks database integrity and supports additive changes. Snapshot, staged restore, foreign-key checks, transactions, IPC serialization and shutdown flushing are present. Test cases cover incompatible inputs, transaction rollback and profile isolation. An exclusive lock, an unreadable database path, corrupt bytes, SQLite page exhaustion and an interrupted writer were exercised with throwaway databases. The private preview disabled watchers and startup scans and checked history, ownership, favorites and video path equality. Missing files were retained. A full power-loss test, real disk exhaustion and every previous-version migration remain outside verified coverage.

## 9. Performance benchmarks

See the measurements below and the accompanying performance report. The fastest normal launches followed a warm filesystem cache. These are observations on one machine.

## 10. Memory and resource usage

The process working-set metric sums Electron browser, GPU, renderer and utility processes. Shared pages can be counted more than once. Compatibility conversion can consume additional memory. The normal service allows a single active FFmpeg compatibility stream. It stops a replaced child and shuts down owned tools at exit. Metadata and thumbnail jobs have output limits and timeouts. Preview text-track extraction also cancels when the source changes or the client disconnects.

## 11. Playback reliability

The original player could reapply its initial position after optimistic progress changed the current queue item. The playlist also treated a stale history object as a restart request. In the earlier test the database saved 22.022 seconds and immediate reopen showed about one second. The repaired player waits for progress, seeds a direct stream once and sends deliberate replay through the same ordered per-video queue as seek and exit. The automatic playlist action now requests resume.

A private real lecture advanced through six rail transitions and reopened near the stored time. As the last lesson had no next item, the successful boundary check went back one and then forward. On a real dual-audio TV episode, the target was 1,743 seconds. After switching episodes and going home the store retained 1,747.54 seconds. A full restart returned that same value and playback reached 1,748.71 seconds. Intentional replay, accidental zeros, backward movement and queued writes are separate unit cases. A second run of the rebuilt preview retained 1,747.22 seconds and resumed to 1,748.30 seconds. Neither run reproduced an unrequested zero. This evidence does not exclude all races on abrupt power loss.

## 12. Audio compatibility

On six personal samples a range request matched the first 4 KiB of the actual source. Moving, nonblank decoded frames, audio signal and durations were checked against FFprobe. Samples included H.264 with AAC, dual AAC with ASS subtitles, and H.264 with E-AC-3 through compatibility mode. QA muted its own output and sampled decoded audio. Speaker output and subjective lip sync were not calibrated. The isolated preview displayed 1,402 cues from an original text track. That preview-only check cannot establish subtitle support in the production binary.

## 13. Study profile verification

Real lesson playback covered a database lecture, programming and socket programming. No separate networking course was found in the current personal catalog. Synthetic folder scenarios are identified separately. Copied reports, matching decisions and playlists were verified independently of personal history. Course tests cover CSV and JSON errors, size and row limits, source identity, duplicates, missing and extra entries, manual decisions, stale order, natural sort, synchronization and persistence.

## 14. Entertainment profile verification

Movie, series, episode handoff and another entertainment video played with a disposable catalog. Current UI captures and assertions confirmed the test song appeared in Music and was absent from the movie and series lists. Automated classification and ordering tests complement this sample. No claim is made that every song, every recommendation or every ambiguous file name is categorized correctly.

## 15. Sidebar verification

The production build retained 220 and 72 pixel widths and the 155 ms timing. Both empty profiles completed eight toggles and a reversal. In the loaded profile, six transitions preserved the video element and playback. Slow frames remain measurable. Manual inspection of every tooltip, keyboard sequence and dialog is still needed.

## 16. Playlist import and matching verification

Two copied course states matched current local IDs and source metadata. Compatible manually confirmed links were retained. The package test exercised manual repair and restore, random lesson, checkbox selection, filters, pagination, bulk confirmation, cancel, replace and persistence. No source video was written. Report contents and test evidence are private. No automated URL extraction or cloud service was added.

## 17. UI and display verification

A Chromium emulation run on the packaged application tested 1280×720, 1366×768, 1536×864, 1600×900, 1920×1080, 2560×1440 and 3840×2160 with device scale factors 1, 1.25, 1.5, 1.75 and 2 on both empty dashboards. All 70 checks passed for viewport width, document overflow, content offset and toggle dimensions. These are CSS viewport simulations. Eleven additional window widths and a native maximize, minimize, restore and resize sequence passed. These checks do not represent 70 physical Windows display configurations or a full accessibility audit.

## 18. Stability testing

The first run reached 1,020 s at minute 17. The next sample could no longer find the player. The disposable database indicated the file end, 3,720 seconds. FFprobe decoded all 11,160 source frames. Input was not recorded in this run, which overlapped other interactive automation. For the repeat, the test explicitly hid the main window after the delayed splash and recorded input, seeks, playback events and request errors. The original early stop remains unexplained. No change was made to production playback to force the result.

A repeat run of the packaged app played a 62-minute generated H.264 file for **60 full minutes** in a disposable profile. It decoded 10,805 frames with zero drops. The 61 once-per-minute samples all advanced. The only recorded playback event after observation began was the expected pause at shutdown. The live position at minute 60 was 3,600.22 s and the most recent save was 3,597.19 s. On exit the database held 3,600.26 s and passed integrity and foreign-key checks. The 240 × 136, 3 fps silent clip tests the clock and persistence. A long high-bitrate movie or transcode may behave differently.

In that run four Electron processes remained present at every sample. The initial combined working set was 615.4 MiB. Minutes 1–60 ranged from 442.9 to 582.4 MiB, median 462.4 MiB, ending at 463.5 MiB. Summed CPU averaged 6.5%, range 6.2–8.6%. Maximum sampled save lag was 3.1 s. Closing took 409 ms. No LocalFlix, FFmpeg or FFprobe process remained in the post-test check. The sample does not establish absence of leaks in other scenarios.

Disposable database fault cases passed. A secondary instance returned without displacing the first. An abrupt exit after a committed settings write and three immediate restarts preserved the volume. Rename, simulated loss of a folder, an interrupted scan during thumbnail generation and a fresh rescan retained the original media fingerprint, identifiers, favorites, saved time and playlist membership.

## 19. Issues discovered

The register counts root findings once. There are **14 findings**. None is P0. Six are P1, six are P2 and two are P3. Eight have a verified correction and six remain open or partially addressed. Dependency advisories are tracked as one maintenance item. Unverified clean installation is a mandatory gate separately from this defect count.

| ID | Severity | Description | Fix | Retest | Status |
| --- | --- | --- | --- | --- | --- |
| R1 | P1 | Reopening a lesson could resume at zero | Resolve saved progress once, order restarts, remove stale replay decision | Lecture and episode restart, exit and unit cases | Fixed |
| R2 | P1 | Preview catalog paths were replaced with one generated video | Separate a guarded copy with original paths from the synthetic mode | Six file and decoded-stream comparisons | Fixed |
| S1 | P1 | Build-machine paths in the generated Prisma client | Normalize each resolved root, reject profile paths at packaging | Rebuilt ASAR, privacy scan, regression cases | Fixed |
| S3 | P1 | Outdated native media decoders | Replace with traceable maintained builds and rerun codec checks | Current hashes and codec behavior checked, upgrade outstanding | Open |
| L1 | P1 | Incomplete redistribution evidence for native components and assets | Obtain corresponding source, required notices, build records and provenance | Notices generated, obligations still under review | Open |
| R3 | P1 | First unattended playback run terminated early | Record media and input events, keep test window hidden after splash, investigate termination | See section 18 | Open |
| S2 | P2 | Unrestricted development renderer origin | Limit development to loopback and reject unrelated origins | Startup with invalid server setting, packaged isolation | Fixed |
| S4 | P2 | Advisory findings in the npm graph | Apply compatible patch, plan remaining dependency work | Local graph comparison, fresh final registry check unavailable | Partial |
| P1A | P2 | Playback updates caused unrelated renders and uneven animation | Narrow subscriptions, profile compositor and layout under playback | Lower mean in paired sample, high tail latency persists | Partial |
| T1 | P2 | Baseline runner could not load the SQLite built-in in two suites | Use supported Node resolution in test code | Full suite executed | Fixed |
| T2 | P2 | Two historical UI scripts wait for retired selectors | Preserve the old checks and add current-interface coverage, port remaining assertions separately | Current UI checks pass. Two legacy scripts still fail | Partial |
| T3 | P2 | Scan validation selected both the sidebar and page title | Limit the query to the intended page | Full cache regression passed | Fixed |
| M1 | P3 | Settings and feature information showed obsolete runtime details | Align with installed versions | Packaged settings and build information | Fixed |
| T4 | P3 | One audio sample included a partial post-seek analysis buffer | Take the median of five signal windows, retain the frequency and amplitude checks | Nine track cases passed | Fixed |

## 20. Corrections implemented

The checkpoint protects current development and separates synthetic and original-media previews. The production changes address player initialization, ordered progress writes, development-origin restrictions, cancellation of preview subtitle work, native integrity validation, private build paths, subscriber scope and version text. Regression coverage adds database faults, display emulation, audio sampling, player controls, lifecycle, interrupted scans and playback monitoring. There is no redesign, new remote extraction feature, production database reset or automatic release.

## 21. Before-and-after measurements

Measurements were taken on Windows 11 Home build 26300, a Core i3-10110U with four logical processors, Intel UHD graphics, 7.84 GiB visible RAM and SSD and HDD storage. About 1.64 GiB of memory was free at discovery. The physical desktop was 1920 × 1080. The builds were unpacked Windows x64 applications. Timing includes QA overhead. Real-library runs used 736 registered items and local original media. No generated media represented that dataset.

| Metric | Before | After | Improvement | Evidence |
| --- | ---: | ---: | --- | --- |
| Loaded Study including selection | 7.08 s | 7.38 s | 0.30 s slower | Same copied library, guarded startup |
| Idle working set | 630 MiB | 634 MiB | 4 MiB higher | Electron process sums after load |
| Lecture start | 3.34 s | 2.78 s | 0.55 s faster | Double click to verified frame including a 650 ms observation interval |
| Lecture working set | 946 MiB | 924 MiB | 22 MiB lower | Browser, GPU, renderer and utility working sets summed |
| Playback CPU sample | 38.1% | 35.6% | 2.5 percentage points lower | Electron application metrics, one sample each |
| Mean animation frame gap | 52.5 ms | 47.5 ms | 5.0 ms lower | Six collapses or expansions while playing |
| 95th percentile gap | 116.8 ms | 116.6 ms | Essentially unchanged | 32 and 34 sampled gaps respectively |
| 99th percentile gap | 116.8 ms | 133.2 ms | 16.4 ms higher | Small sample, sensitive to outliers |

Playback advanced through all six toggles in both runs. Widths alternated 72 and 220 pixels. The 155 ms animation setting specifies duration. Frame pacing during active playback did not meet a smooth 60 Hz target. The timeline subscription was narrowed to keep player ticks out of the large playlist and the application shell. The Electron patch also changed between these samples. These observations cannot isolate a causal speedup. An additional concurrent-build run produced a mean gap of 327 ms. It is excluded from the comparison because of severe contention.

The broader real-media run measured 3.20 s for a TV episode with E-AC-3 compatibility audio. It used at most 1,058 MiB across sampled Electron working sets. The mixed direct-play cases started between 1.79 s and 20.75 s, including the heavily contended lecture. GPU utilization, per-query SQLite latency, complete disk I/O, full peak committed memory and hardware-specific decoding were not instrumented. A hidden automation window and a foreground user session can have different scheduling. Working sets include shared pages.

## 22. Automated test results

The corrected checkpoint baseline passed 371 tests. Final runs of the main and clean source trees passed **378 of 378 Vitest tests in 37 files**, with zero failed or skipped. The final clean-tree run took 27.04 s. TypeScript checks for both targets and the zero-warning ESLint check passed. The production build, artifact verifier and packaged smoke suite passed.

Additional scripts are excluded from that unit-suite total. The current UI, profile, queue, compatibility, portable, match review, ordering, sidebar, scanner, display, lifecycle and media checks passed on retest. Two standalone scripts still require retired UI selectors. The first playback endurance run stopped early. See section 18 and Test-Results.md for the distinction between reruns, partial coverage and unverified scenarios. A full human acceptance pass is outstanding.

## 23. Packaging verification

The existing application identity `com.localflix.app`, LocalFlix.exe name, icon and product name are preserved. The prior RC was 1.2.0-RC1. No conflicting final 1.2.0 tag was found on the reviewed refs. The package uses version 1.2.0 with candidate status documented separately. A version number does not imply publication.

The x64 package was built from a clean checked-out revision. The verified output contains 85 unpacked files totaling 569,436,292 bytes, 782 ASAR entries and 95 package manifests. Verification covered native media hashes, the SQLite engine, runtime SQL, migrations, application resources, license files, expected build metadata and the absence of the guarded preview entry path. Packaged tests used a temporary directory and a restricted executable search path. They passed on a Windows development host. A fresh computer without development tools is still required to prove independence from that host.

| Windows file | Bytes | SHA-256 |
| --- | ---: | --- |
| Setup | 175947624 | `e0a26c270fe2c35bb79f10e8c525c758cc5e7c27e418b273e1e374abfe610ef4` |
| Portable | 175611775 | `42a42cbebca1bdbdf108f7f77507e496eedcf629563f033161ae2d08315e6cb6` |
| Unpacked executable | 251052032 | `6a83b14f9158e0304c887b6871029c97d8630dd6ce28790e8554031536908f57` |

The separate ZIP contains nine files. An independent extraction reproduced all staged file names and digests. Its external SHA-256 is `15c51ff8089753e0fc0af928e413f183b2775af722a8ebcea9f4187b347a3b16`. The ZIP excludes the portable package, developer reports, source and QA files. It is subject to the same distribution hold as the installer.

## 24. Installer verification

No authorized signing certificate was configured. Authenticode reported NotSigned for setup, portable and the unpacked executable. Unknown Publisher and SmartScreen warnings are possible. Microsoft Defender returned exit code 0 and reported no threats in the staged distribution. This is a local point-in-time result. Do not bypass operating-system protections.

NSIS configuration retains the per-user identity, Start menu and desktop shortcuts and does not request deleting application data during uninstall. These configuration checks cannot prove the effects of setup or its uninstaller. A disposable Windows VM or Windows Sandbox was unavailable. The installer was not run on the existing installation. Add or Remove Programs, uninstaller metadata, shortcuts, upgrade, downgrade, uninstall, reinstall, a separate Windows username and a standalone machine without developer tools remain unverified. Portable execution was tested separately with a disposable user-data override. Extraction to first profile choice took 17.38 s. Normal portable execution can open an existing user's production data.

## 25. Licensing review

The distribution includes the project license, Electron license, Chromium notices and generated third-party notices. The lockfile inventory covers development packages as well. Runtime resources include Sharp and libvips, Prisma native code and native media tools. A package inventory cannot establish every transitive license or the rights to artwork, icons or typefaces.

The inspected FFmpeg 6.1.1 essentials and FFprobe 4.0.2 executables were configured with GPL and version 3 options. Before distributing the package, establish a traceable build and a compliant way to deliver matching corresponding source, configuration, applicable modifications, scripts, license texts and notices for those binaries. Review native library and linked codec obligations, installer bundling and asset provenance. The matching source and required distribution arrangements have not been verified. Hold distribution. Review the [FFmpeg licensing guidance](https://ffmpeg.org/legal.html), [security updates](https://ffmpeg.org/security.html) and [GPL version 3 section 6](https://choosealicense.com/licenses/gpl-3.0/) before replacing binaries and repeating the tests.

## 26. Remaining limitations

Use disposable profiles and known test media. Do not test the normal portable executable under an account containing an existing catalog. Test coverage does not extend to every codec variant, subjective audio sync, every keyboard focus state, real Windows DPI transitions, all removable devices, crash timing or untrusted media. Update the dependency review after any runtime change. See the test results and known limitations.

## 27. Release readiness decision

**RED — Distribution blocked.** Resolve the native decoder and redistribution risks, complete clean Windows installation and recovery verification, finish the advisory review and demonstrate acceptable loaded-sidebar performance. Repeat all relevant tests and privacy checks on the exact resulting package. Obtain explicit approval before publishing. No automatic merge, tag or release is appropriate.

## 28. Rollback instructions

1. Leave existing installations and catalogs in place. For the guarded preview, quit the separate test process and retain its entire session. No production restore is required for this evaluation.
2. To recover the project, verify the private backup manifest, then clone its bundle into a new directory. Select the saved head, apply the recorded staged and unstaged patches in order, then restore the recorded untracked files. The saved source tree is an independent copy. Follow the private restore instructions.
3. For an authorized data recovery, close every app and tray instance first. Back up the entire current user-data folder, including any SQLite sidecars. Check a separate copy of a compatible snapshot with `PRAGMA integrity_check` and `PRAGMA foreign_key_check`. Use a spare profile to verify that both profiles, history, folders and playlists load. Keep the previous installation, previous data and new data distinct.
4. Never combine sidecars from different snapshots. Never use a production catalog to test migrations or revert a schema in place. Verify the database, media links, saved positions and preferences after any approved recovery. If verification fails, close the app and preserve both copies for investigation.
