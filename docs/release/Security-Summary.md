# LocalFlix Windows security summary

**RELEASE CANDIDATE — NOT YET VERIFIED FOR DISTRIBUTION**

## Security audit

| ID | Severity | Component and evidence | Correction and retest | Residual risk |
| --- | --- | --- | --- | --- |
| S1 | P1 | Generated Prisma client resolved build and dependency paths outside one another. A first private package contained both. | Normalize both roots and fallback paths. Reject a Windows profile path in the archive. Two regression tests and a new archive scan cover this. | Scan each target separately. |
| S2 | P2 | Development renderer URL came directly from the environment. | Bind Vite to IPv4 loopback and allow only the configured local origin. Packaged sessions ignore a supplied dev URL. | The local development server must still be trusted. |
| S3 | P1 | FFmpeg and FFprobe executables are older than subsequent upstream security fixes. | Verify bytes against installed packages and restrict local protocols. Keep external distribution on hold pending updated, traceable builds and codec retests. | A file being local does not make a decoder safe. |
| S4 | P2 | Toolchain advisories remain in the lockfile. | Non-forced isolated fix trial produced no dependency version changes. Upgraded Electron one patch and reran checks. | Major changes to bundling, testing and packaging need a dedicated migration. |

The main and splash windows use sandboxing, context isolation and disabled Node integration. The renderer has a bridge instead of arbitrary IPC. The main window denies popup creation and navigation, restricts permissions and retains web security. Packaged menus omit developer tools. Development and QA debugging are separate from normal startup. The HTML policy denies plugins and frames, restricts scripts to the application and admits loopback media. Inline styles and local development connection origins remain allowed. This review checks configuration and known flows and does not certify every IPC input or browser behavior.

The IPC wrapper verifies the owning window and main frame. Media streaming uses a random loopback prefix, origin checks, active-profile ownership, file validation and bounded ranges. A video identifier is converted to a validated watch URL for the existing user-triggered external action. No new URL extraction is present. Review followed the [Electron security checklist](https://www.electronjs.org/docs/latest/tutorial/security).

## Dependency audit

The baseline npm graph reported 21 affected packages including four critical, eleven high and six moderate. The production-filtered graph reported four high entries involving Prisma CLI/configuration, deepmerge-ts and effect. These counts include transitive and meta-advisories. They are not counts of exploitable defects in the executable. None of the flagged package names appeared among the 95 package manifests identified in the final ASAR. That comparison is not a vulnerability scan of bundled JS, shared libraries, Chromium or native tools.

A dry, isolated non-forced lockfile correction left the versions unchanged. Electron moved from 45.8.2 to 45.8.3. The build uses a locked npm tree, local binaries and electron-builder 24.13.3. The build host uses Node 22.14.0, whereas the packaged Electron runtime reported Node 24.24.0. The CLI warned about the legacy Prisma package configuration and Vite's CJS API. Revisit those migrations and major upgrades to Vite, Vitest and electron-builder separately. npm also identified three extraneous optional platform packages on this host. A repeat npm audit was blocked by automatic approval review because a registry request could disclose dependency metadata. The only lockfile package version changed since the initial advisory report was Electron. No affected package node was upgraded. A fresh advisory check on the final tree remains outstanding. Desktop verification includes a CycloneDX lockfile inventory and a separate list derived from the packaged application.

## Privacy audit

The release configuration includes the renderer bundle, main, preload, worker, icons, migrations, runtime SQL, Prisma, native media tools and production resources. A private scan compared shipped bytes with real catalog paths and identifiers without recording those values here. It also checked for database sidecars, media, logs, caches, developer launchers, source maps and local profiles. The first candidate failed and was superseded. No private database was sent to a service. No external binary analysis was used. The normal runtime does not require a web service for local playback. Intentional external links are separate from the offline paths tested. No packet-level telemetry audit was performed.

## Database audit

The packaged application uses a per-user SQLite database and a runtime schema at version 3. The development database, temporary test profiles and guarded real-media preview have independent locations. Startup checks database integrity and supports additive changes. Snapshot, staged restore, foreign-key checks, transactions, IPC serialization and shutdown flushing are present. Test cases cover incompatible inputs, transaction rollback and profile isolation. An exclusive lock, an unreadable database path, corrupt bytes, SQLite page exhaustion and an interrupted writer were exercised with throwaway databases. The private preview disabled watchers and startup scans and checked history, ownership, favorites and video path equality. Missing files were retained. A full power-loss test, real disk exhaustion and every previous-version migration remain outside verified coverage.

## Signing and local scan

Windows Authenticode reported NotSigned. No authorized signing configuration was available. Microsoft Defender reported no threats during its scan of the staged distribution. This result cannot rule out all security problems or establish publisher identity. Distribution remains on hold for the native decoder, dependency, stability and licensing reviews.
