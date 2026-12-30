# LocalFlix 1.2.0 for Windows x64

**RELEASE CANDIDATE — NOT YET VERIFIED FOR DISTRIBUTION**

This build is for private evaluation. It is unsigned. Keep the previous working installation and a verified data backup until upgrade and rollback have been exercised on a disposable Windows account.

## Changes since the earlier candidate

- Study playlists support local CSV and JSON course outlines. Review matches, approve selected suggestions, correct individual assignments and switch between saved custom and imported order.
- The sidebar uses 220 and 72 pixel widths, reversible 155 ms motion, keyboard access and Quick Playlists. Reduced motion remains available.
- Opening a lesson now requests its saved position. Progress updates no longer repeat the initial seek. Deliberate replay uses the same write queue as seeking and closing.
- Playback clock changes update the small playlist timeline independently from lesson rows.
- Packaging uses Electron 45.8.3. Build checks verify the native tools, reject private files and check for paths left by Prisma generation.

## Before testing

Read INSTALLATION.md and KNOWN-LIMITATIONS.md. Verify file hashes. Keep this candidate internal. The package contains no supplied library or courses. It uses the normal LocalFlix profile location and can upgrade that profile. Use a disposable Windows environment for evaluation.
