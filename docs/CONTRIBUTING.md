# Developer Contributing & Coding Standards Guide

Thank you for contributing to **LocalFlix**! Follow these guidelines to ensure code consistency and maintainability.

---

## 1. Development Principles

1. **Single Source of Truth**: Reusable components (`MediaCard.tsx`) must be updated globally rather than duplicated across pages.
2. **Strict TypeScript Types**: Zero `any` types allowed in core services or store interfaces.
3. **Thread Isolation**: Never run synchronous blocking file operations on the main process thread; use worker threads or async stream discovery.

---

## 2. Commit & PR Standards

- **Commit Message Format**:
  - `feat(scanner): add worker thread pause support`
  - `fix(player): resolve subtitle offset calculation`
  - `perf(ipc): throttle progress ticks to 250ms`

---

## 3. Pull Request Checklist

- [ ] Code passes `npx tsc --noEmit` with **0 errors**.
- [ ] No regression introduced in video playback, scanning, or library removal.
- [ ] Documentation updated in `/docs` if architecture or features modified.
