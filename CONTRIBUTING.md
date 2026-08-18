# Contributing to LocalFlix

Thank you for your interest in contributing to **LocalFlix**! We welcome contributions, bug reports, feature requests, and pull requests.

---

## 1. Code of Conduct & Development Principles

To maintain high code quality and architectural integrity, please adhere to these core rules:

1. **Single Source of Truth (DRY)**: Reusable components (e.g. `MediaCard.tsx`, `ProgressBar.tsx`) must be updated globally rather than duplicated across pages.
2. **Worker Thread Concurrency**: Never execute heavy synchronous file operations (`ffprobe`, `sharp`) on the main electron process. Offload to `worker_threads` or async pipelines.
3. **Event Loop Health**: Ensure the main process event loop latency stays under 15ms by yielding execution via `setImmediate()`.
4. **Offline-First Security**: Never add telemetry, tracking pixels, or remote analytics that expose local media filepaths or personal user data.

---

## 2. Getting Started Locally

### Prerequisites
- **Node.js**: v20+ or v22+ (LTS recommended)
- **npm**: v10+
- **Git**

### Setup Instructions
```bash
# Clone the repository
git clone https://github.com/your-username/localflix.git
cd localflix

# Install dependencies
npm install

# Generate Prisma ORM client
npm run prisma:generate

# Start the Vite + Electron development environment
npm run dev
```

---

## 3. Development Scripts

| Command | Purpose |
| :--- | :--- |
| `npm run dev` | Starts Vite dev server and launches Electron desktop window |
| `npm run test` | Runs the full Vitest unit & integration test suite |
| `npm run build:fast` | Typechecks via `tsc`, generates Prisma client, and builds Vite bundles |
| `npm run build` | Builds production Electron binaries (NSIS installer & Portable executable) |
| `npm run prisma:migrate` | Runs Prisma SQLite database migrations |

---

## 4. Submitting Pull Requests

1. **Fork & Branch**: Create a feature branch from `main` (e.g. `feat/subtitle-support` or `fix/scanner-pause`).
2. **Type Safety & Tests**: Ensure all tests pass (`npm run test`) and typechecks succeed (`npm run build:fast`).
3. **Commit Messages**: Follow conventional commits:
   - `feat(scope): add new feature`
   - `fix(scope): resolve bug`
   - `perf(scope): performance optimization`
   - `docs(scope): documentation update`
4. **Pull Request**: Submit a clear PR describing the change, motivation, and manual verification steps.

---

## 5. Technical Documentation Knowledge Base

For in-depth architecture and design documents, check out the [`docs/`](./docs/README.md) directory:
- [Architecture & Concurrency](./docs/ARCHITECTURE.md)
- [Worker Threads Architecture](./docs/WORKERS.md)
- [Database Schema & ORM](./docs/DATABASE.md)
- [Scanner Pipeline](./docs/SCANNER.md)
- [Performance & Diagnostics Guide](./docs/PERFORMANCE.md)
