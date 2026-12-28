# Study Profile

The **Study** workspace (`LOCALSTUDY`) is designed for structured offline video courses, lectures, and learning paths without mixing entertainment content into study shelves or statistics.

## Navigation

- **Home**: Continue Learning, streak, daily goal, and quick metrics.
- **Search**: Search lessons, courses, subjects, and resolutions.
- **Course Library**: Manage registered course folders, monitor per-folder scan progress, toggle folder watchers, and manually rescan or remove targets safely.
- **Learning Paths**: View and play linked folder playlists and manual study playlists.
- **Learning Hub**: Study overview and structured learning tools.
- **Tags / Statistics / Settings**: Profile-scoped tags, study time stats, and preferences.

## Automatic Folder Playlists

1. Register a new folder in **Course Library** via **Add Folder Target**.
2. LocalFlix records a `StudySource` link and creates a matching editable playlist (even if the folder starts empty).
3. As committed video batches finish scanning, lessons appear in the playlist using natural ordering (`src/shared/lecture-order.ts`) — unit/chapter folders, numeric prefixes, and Hindi digits are sorted numerically.
4. Thumbnail extraction does not block playlist population.

## Customizing Linked Playlists

Open **Edit Playlist Details** (from **Learning Paths**, the expanded sidebar, or the **Quick Playlists** `⋮` menu):

- Rename the playlist, update its description, or assign a custom cover.
- Toggle **Auto-sync with Source Folder** independently of the filesystem watcher.
- Reorder lessons manually in **Custom Order**; future arrivals append in natural order.
- Click **Reset to Automatic Order** to restore natural sequence without losing memberships.
- Removing an individual lesson excludes it via `StudyOverride` so rescans do not re-add it unless you manually add it back.
- Deleting a linked playlist keeps your original videos and watch history intact and suppresses automatic recreation until you explicitly click **Create Playlist** on the folder card.

## Playback & Progress

- Playback continues seamlessly when synchronized playlist membership updates in the background.
- Outgoing resume progress commits immediately when seeking, switching lessons, closing the player, or exiting LocalFlix.
- Bookmarks, timed notes, A–B loop, playback speed, Audio Mode, and Focus Mode remain available inside the player.
