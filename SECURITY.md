# Security Policy

## Candidate policy

Version 1.2.0 is an unsigned Windows evaluation build. External distribution is on hold. Use files from trusted sources and disposable test profiles. Report sensitive findings privately using the repository security advisory channel where available. Never include credentials, real library paths, database files, media, watch history or screenshots containing personal information in public issues.

The [release audit](docs/release/LOCALFLIX-PRODUCTION-AUDIT.md) lists open native media, dependency, licensing and verification work. A checksum can detect a changed artifact. It does not authenticate the publisher.

## Reporting a Vulnerability

If you discover a security or privacy vulnerability in LocalFlix:

1. **Do not disclose details publicly** in public GitHub issues, pull requests, or discussions.
2. Report responsibly through the repository maintainer via GitHub's security advisory flow if enabled on the repository, or open a minimal contact issue requesting a private channel without sharing exploit details, credentials, or personal data.
3. Include where possible:
   - Vulnerability class (e.g., IPC ownership bypass, path traversal, CSP issue, dependency flaw).
   - Minimal reproduction steps using synthetic files only.
   - Expected vs. actual behavior and potential impact.

## Security Architecture & Privacy Invariants

- **Offline-First**: Zero telemetry, analytics, remote font loads, or cloud uploads.
- **Renderer Hardening**: `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, strict offline Content-Security-Policy, external navigation denied, and explicit `contextBridge` API surface.
- **IPC Ownership**: Sensitive IPC channels validate caller window/frame origin and active profile ownership before reading or mutating records.
- **Loopback Media Server**: Bound strictly to `127.0.0.1` with a per-launch random UUID route prefix, origin checking, `X-Content-Type-Options: nosniff`, `Cache-Control: no-store`, and active-profile database lookups.
- **Child-Process Safety**: FFmpeg and FFprobe are invoked using argument arrays without shell string interpolation.

## Dependency Security

- Run `npm audit` and `npm audit --omit=dev` periodically to review advisories.
- Do not run `npm audit fix --force` blindly; validate compatible upgrades against Prisma, Electron, Sharp, and Vitest regression suites.
- Packaged Windows builds exclude development dependencies and the `prisma` CLI from `app.asar`.
