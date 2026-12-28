# LocalFlix Roadmap

## Completed (through `1.2.0-RC1`)

- Dual-profile offline desktop architecture (**Entertainment** and **Study**).
- Original LocalFlix UI restored and stabilized.
- Smart TV Series, Season, and Episode grouping with chronological Up Next sequencing.
- Automatic Study folder-linked playlists with natural ordering, manual reordering, persistent exclusions, auto-sync toggle, and deletion suppression.
- Folder-scoped scan progress isolation, validated thumbnail cache reuse, and floating Help/task clearance.
- FFprobe/FFmpeg compatibility streaming for legacy containers and Dolby audio (`AC3`, `E-AC3`, `DTS`) with multi-audio switching and bounded probe caching.
- Persistent global collapsible sidebar (`260 px` / `72 px`) and collapsed-rail **Quick Playlists** floating panel with conditional Unicode search.
- Production hardening: strict offline CSP, bundled fonts, active-profile IPC scoping, media-type enum check, removed unused `/api/media` route, React `ErrorBoundary`, hidden `Edit`/`Window`-only packaged menu, off-screen window bounds recovery, `Search` blur history fix, and shared formatting helpers.

## Implemented — Pending Final Manual / Environment Validation

- Clean Windows Sandbox/VM install, upgrade, and uninstall lifecycle verification.
- Physical Windows DPI scaling (`125%`–`200%`) and multi-monitor move verification.
- Continuous 30–60 minute playback endurance soak on target hardware.
- User acceptance approval of `1.2.0-RC1` prior to creating a stable `v1.2.0` tag or GitHub Release.

## Planned

- Study course chapter and module organization.
- Lecture-linked PDF and website reference attachments.
- Enhanced timestamp-based lecture notes and completion reporting.
- Ongoing performance and dependency maintenance (including tracking Prisma CLI dev-tool advisories).
- Windows Authenticode code signing (when a signing certificate is available).

## Future Considerations

- Optional isolated portable data-directory mode (storing data beside the portable executable when explicitly enabled).
- Potential macOS / Linux build evaluation after Windows `1.2.0` stabilizes.

> Note: YouTube playlist integration was deliberately discontinued and is not part of the active roadmap.
