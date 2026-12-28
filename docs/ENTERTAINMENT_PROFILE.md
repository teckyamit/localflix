# Entertainment Profile

The **Entertainment** workspace (`LOCALFLIX`) organizes locally stored movies, TV series, music, and personal playlists completely independently from Study.

## Navigation

- **Home**: Continue Watching, recently added titles, quick counts, and favorites.
- **Movies**: Feature films separated cleanly from music and TV episodes.
- **TV Shows**: Automatic virtual series grouping with toggleable **Series** and **Episodes** views.
- **Music**: Music and music videos isolated from movie and TV recommendation shelves.
- **Search / My Library / Playlists / Tags / Statistics / Settings**: Profile-scoped library management and analytics.

## Smart TV Series, Season & Episode Management

- **Series View**: Displays one card per detected show with season count, episode count, watched progress, and resume action.
- **Season Selector & Episode List**: Opening a series displays all detected seasons sorted numerically with clean episode rows and play/resume actions.
- **Filename Normalization (`upNextResolver.ts`)**: Handles leading sequence prefixes, dots/underscores, `S01E01` / `1x05` / `Season 1 Episode 4` / `S05Ep1`, multi-episode packs (`(Ep 06-10)`), numeric titles (`1899`, `24`, `3 Body Problem`), and spinoff separation without modifying original files.
- **Season 0 Specials**: Isolated from standard chronological playback unless explicitly selected.

## Up Next & Episode Transitions

- Playing any episode resolves the queue for that series only — unrelated shows never appear in **Up Next**.
- Previous and Next buttons, keyboard shortcuts, and autoplay share the same centralized queue resolver.
- When a season ends, playback transitions cleanly to the next available season of the same series, displaying a separator when applicable.
- Seeking and immediately switching episodes commits the outgoing position synchronously so **Previous Episode** / **Continue Watching** stays accurate immediately and after restart.
