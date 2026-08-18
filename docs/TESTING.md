# Testing, Stress Testing & QA Guide

This document details unit testing, stress testing methodologies, and regression testing procedures for **LocalFlix**.

---

## 1. Automated Testing Scripts

```bash
# Run Vitest test suite once
npm run test

# Run Vitest in watch mode
npm run test:watch

# Execute TypeScript type safety verification
npx tsc --noEmit
```

---

## 2. 10,000 Video Workload Stress Testing

To verify zero window freezes (`Not Responding`):
1. Launch 10,000 video folder scan.
2. Open `<Ctrl+Shift+D>` Dev Diagnostic Panel.
3. Observe **Renderer FPS** (remains 58-60 FPS) and **Event Loop Lag** (remains <15ms).
4. Perform rapid window dragging, resizing, Alt+Tab, and 4K video playback during active background scan.
