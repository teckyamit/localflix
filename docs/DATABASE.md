# Database Architecture & Schema Guide

This document details the SQLite database architecture, Prisma ORM schemas, indexed queries, transaction batching, and integrity strategies used in **LocalFlix**.

---

## 1. Database Engine & Location

- **Engine**: SQLite 3 (via `@prisma/client` & `prisma` 6.1.0)
- **Database File**: `localflix.db` located in user data directory (`app.getPath('userData')`).
- **ORM Schema File**: [prisma/schema.prisma](../prisma/schema.prisma)

---

## 2. Core Data Models

```prisma
model Profile {
  id        String   @id @default(uuid())
  name      String
  avatar    String?
  mode      String   @default("ADULT") // ADULT, KIDS, EDUCATION
  theme     String   @default("DARK")
  isDefault Boolean  @default(false)
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  folders      Folder[]
  videos       Video[]
  playlists    Playlist[]
  watchHistory WatchHistory[]

  @@map("profiles")
}

model Folder {
  id         String   @id @default(uuid())
  profileId  String
  path       String
  videoCount Int      @default(0)
  totalSize  BigInt   @default(0)
  lastScanned DateTime?
  createdAt  DateTime @default(now())
  updatedAt  DateTime @updatedAt

  profile Profile @relation(fields: [profileId], references: [id], onDelete: Cascade)
  videos  Video[]

  @@unique([profileId, path])
  @@map("folders")
}

model Video {
  id          String   @id @default(uuid())
  profileId   String
  folderId    String
  filePath    String
  fileName    String
  fileSize    BigInt
  title       String
  mediaType   String   @default("OTHER_VIDEO")
  type        String   @default("MOVIE")
  artist      String?
  album       String?
  genre       String?
  year        Int?
  description String?
  duration    Float    @default(0)
  width       Int      @default(0)
  height      Int      @default(0)
  codec       String?
  resolution  String?
  posterPath  String?
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  profile      Profile        @relation(fields: [profileId], references: [id], onDelete: Cascade)
  folder       Folder         @relation(fields: [folderId], references: [id], onDelete: Cascade)
  watchHistory WatchHistory?
  playlists    PlaylistItem[]
  tags         VideoTag[]

  @@unique([profileId, filePath])
  @@index([profileId, mediaType])
  @@index([profileId, type])
  @@map("videos")
}
```

---

## 3. Performance & Optimization Strategies

### A. Batch Writes Queue (`DatabaseQueue`)
- Instead of executing single `upsert` calls for every file, `DatabaseQueue` aggregates up to **50 items** or waits **200ms**, executing batch insertions within an atomic transaction:
```ts
await prisma.$transaction(
  items.map((item) =>
    prisma.video.upsert({
      where: { profileId_filePath: { profileId: item.profileId, filePath: item.filePath } },
      create: item,
      update: item,
    })
  )
);
```

### B. Compound Indexing
- `@@unique([profileId, filePath])`: Guarantees fast O(1) lookups during scanning.
- `@@index([profileId, mediaType])` & `@@index([profileId, type])`: Accelerates filtered catalog queries on Movies, TV Shows, Music, and Tags pages.

### C. Safe Atomic Deletions (`SafeRemovalService`)
- Deleting a folder target executes an atomic `prisma.$transaction([])` deleting related records in strict foreign key order (`VideoTag` -> `PlaylistItem` -> `WatchHistory` -> `Video` -> `Folder`).
- Guarantees zero orphan records or database corruption if the app is interrupted.
