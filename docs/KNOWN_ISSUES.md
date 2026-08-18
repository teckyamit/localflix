# Tracked Known Issues & Workaround Matrix

This document tracks known issues, severity levels, resolution statuses, and workarounds in **LocalFlix**.

---

## Active Issues Matrix

| ID | Issue Description | Severity | Status | Module | Workaround |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **ISSUE-01** | High latency when scanning un-cached SMB network drives | **Low** | Workaround | `Scanner` | Enable OS SMB caching or copy media library to local SSD for fastest indexing. |
| **ISSUE-02** | 10-bit HEVC playback stutter on legacy GPUs | **Low** | Resolved | `Player` | Ensure GPU Hardware Acceleration is enabled in OS display settings. |

---

## Reporting New Issues

When reporting new issues, provide:
1. OS Version (Windows 10/11, macOS, Linux).
2. Diagnostic Log snapshot from `<Ctrl+Shift+D>` Dev Diagnostic Panel.
3. Steps to reproduce.
