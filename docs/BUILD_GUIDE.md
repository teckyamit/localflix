# Development Setup, Build & Packaging Guide

This document details the environment setup, Vite compilation, Prisma schema generation, and `electron-builder` packaging procedures for **LocalFlix**.

---

## 1. Development Scripts

```bash
# Start Vite development server & Electron
npm run dev

# Regenerate Prisma Client types
npm run prisma:generate

# Execute fast TypeScript check & Vite build
npm run build:fast

# Build production Electron executables (NSIS Setup & Portable)
npm run build
```

---

## 2. Packaging Configuration (`package.json`)

- **Output Directory**: `release/`
- **Targets**: `nsis` (Windows Setup Installer), `portable` (Standalone Portable Executable)
- **Unpacked Native Dependencies**: `.prisma` and `@prisma` are unpacked via `asarUnpack` to prevent SQLite native binary load failures inside ASAR archives.
