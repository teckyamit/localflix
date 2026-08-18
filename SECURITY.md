# Security Policy

## Supported Versions

| Version | Supported          |
| ------- | ------------------ |
| 1.0.x   | :white_check_mark: |
| < 1.0   | :x:                |

## Reporting a Vulnerability

We take security seriously. If you discover a security vulnerability within LocalFlix, please report it responsibly.

### How to Report

1. **Do not disclose vulnerabilities publicly** via GitHub issues, discussions, or social media.
2. Please create a private security advisory through the GitHub repository's **Security** tab -> **Advisories** -> **Report a vulnerability**, or email the maintainer directly.
3. Provide detailed information including:
   - Type of issue (e.g. IPC injection, path traversal, RCE, arbitrary file read)
   - Step-by-step instructions or reproduction script
   - Expected impact and affected platforms (Windows, macOS, Linux)
   - Potential remediation or patch if known

### Response Timeline

- **Initial Response**: Within 48 hours acknowledging receipt of report.
- **Assessment & Triage**: Within 5 business days.
- **Fix & Disclosure**: Coordinated release and public advisory once a patch is published.

## Local Data & Privacy Security Principles

LocalFlix is an offline-first desktop application designed with the following security invariants:
- **Zero External Telemetry**: No user video filenames, personal directories, or watch history are transmitted over the internet.
- **IPC Sandboxing**: Renderer process uses Electron `contextBridge` with explicitly exposed IPC methods. Direct `ipcRenderer` or Node.js primitives are not accessible to renderer scripts.
- **Event Loop & Concurrency Isolation**: Heavy metadata probing (`ffprobe`) and thumbnail rendering (`sharp`) execute in isolated Node.js `worker_threads` to prevent denial-of-service or UI thread hangs.
- **Path Sanitization**: Scanner pipelines normalize and sanitize paths before database persistence.
