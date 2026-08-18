# Workspace Guidelines & Mandatory Development Rules

## Global Reusable Architecture Rule (MANDATORY)

Every new feature, enhancement, bug fix, or UI improvement in **LocalFlix** must be implemented globally using a reusable, single-source-of-truth architecture.

### Requirements:

1. **Single Source of Truth**
   - Every feature must have one shared implementation.
   - If multiple pages use the same component or data, update the shared component/service instead of duplicating code.

2. **Global UI Components**
   Use reusable components for:
   - Media Cards (`src/renderer/src/components/common/MediaCard.tsx`)
   - Buttons, Badges, Progress Bars, Player Controls
   - Search Bar, Sidebar, Top Navigation, Context Menus
   - Dialogs, Tooltips, Empty States, Loading Skeletons
   - *Rule*: Updating a shared UI component must automatically update every page where it is used.

3. **Shared Business Logic**
   Create centralized reusable services/stores for:
   - Media Classification (`MediaClassifier`)
   - Metadata Extraction & Thumbnail Generation (`MetadataService`)
   - Playback & Resume History (`usePlayerStore`)
   - Watch Status, Statistics, Search, Filtering, Sorting
   - Playlists, Favorites, Profile Settings (`useMediaStore`)

4. **Global Theme System**
   - Colors, spacing, typography, animations, icons, and badges must come from a centralized design system in CSS tokens (`index.css`) or shared theme utilities.
   - Changing a color token or media theme in one place updates the entire application.

5. **Database & Schema Updates**
   Any Prisma schema change must automatically update:
   - Home, Movies, TV Shows, Music, Music Videos
   - Playlists, Favorites, Search, Statistics, Continue Watching, Recently Added

6. **Navigation Integration**
   New media types or features must automatically integrate across:
   - Sidebar, Search, Library, Filters, Statistics, Context Menus, Player, Playlists, Settings

7. **Backward Compatibility Guarantee**
   Never break playback, resume progress, watch history, database state, scanning, thumbnails, user playlists, or statistics.

8. **Code Quality & DRY**
   - Zero duplicated code.
   - Zero page-specific quick hacks.
   - Zero hardcoded magic strings/values.
   - Strict adherence to DRY, SOLID, and modular component architecture.
