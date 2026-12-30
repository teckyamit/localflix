# LocalFlix 1.2.0 performance report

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

## Additional measurements on the final builds

| Scenario | Result | Method |
| --- | --- | --- |
| Profile selection | Median 2.64 s, range 2.02–3.18 s | Six Windows launches including restarts. No deliberate OS cache flush |
| Shutdown | Median 0.91 s, range 0.57–1.79 s | Six controlled closes from the same group |
| First selections | Study 673 ms, Entertainment 366 ms | Fresh packaged profile, empty dashboard |
| Empty search | 68 ms and 44 ms | Direct IPC to completion |
| Empty dashboard animation | Study 17.27 ms mean, 16.9 / 50.1 ms p95 / p99. Entertainment 16.66 ms mean, 16.8 / 17.3 ms p95 / p99 | Eight toggles plus reversal per profile |
| Packaged working sets | 450 MiB empty, 611 MiB during two-item fixture playback | Sampled Electron processes |
| Scan | 18.63 s on 59 new videos, 683 ms unchanged, 1.15 s with one addition | 59, 0 and 1 FFmpeg thumbnail runs. 113 unrelated thumbnails retained their identity |
| Study playlist creation to sidebar | 396, 209, 177, 278, 363, 929 ms | Generated courses of 10, 50, 111, 250, 500 and 1,000 items. Largest timer gap 94 ms |
| Import | 351 ms for 1,000 entries | Maximum timer gap 76 ms. Fixture tests include filtering and order changes |
| Match review | 143 ms to show a checkbox decision, 1.12 s to apply | Isolated copied course, 77 eligible rows |
| Codec probes | 153–909 ms for six remux or transcode selections including 352 ms for HEVC | Generated clips. Does not measure perceived delay on a full movie |

A second final guarded real-media run reached Study in 7.51 s and reopened in 7.28 s. The idle working set was 638 MiB. The six playback samples used 920–1,117 MiB and 15.4–34.5% CPU. Median direct startup was 1.84 s across five samples, range 1.50–3.05 s. The E-AC-3 sample reached playback in 3.98 s. Six loaded toggles had a 52.4 ms mean gap with 131.7 ms p95 and 134.0 ms p99. A renderer observer after restart reported 22 long tasks with a maximum of 428 ms. This rerun overlapped a low-rate synthetic playback job. It does not establish a persistent gain from the subscription change.

Startup is time to an actionable profile screen or the stated loaded dashboard. Test order and background activity differed. No OS-cold boot, wall-clock benchmark of every route, per-device utilization or installed-on-disk measurement was obtained. The unpacked production footprint is 543.1 MiB. The installer is 167.8 MiB and portable file is 167.5 MiB.

## Extended playback

In that run four Electron processes remained present at every sample. The initial combined working set was 615.4 MiB. Minutes 1–60 ranged from 442.9 to 582.4 MiB, median 462.4 MiB, ending at 463.5 MiB. Summed CPU averaged 6.5%, range 6.2–8.6%. Maximum sampled save lag was 3.1 s. Closing took 409 ms. No LocalFlix, FFmpeg or FFprobe process remained in the post-test check. The sample does not establish absence of leaks in other scenarios.
