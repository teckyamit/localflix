import { useState } from 'react';
import { useMediaStore } from '../stores/useMediaStore';
import { useProfileStore } from '../stores/useProfileStore';
import { useToastStore } from '../stores/useToastStore';

export function StudyPlaylistControls({ id, onReset }: { id: string; onReset?: () => void }) {
  const study = useProfileStore((s) => s.activeProfile?.kind === 'study');
  const link = useMediaStore((s) => s.playlists.find((p) => p.id === id)?.studySource);
  const [busy, setBusy] = useState(false);
  if (!study || !link) return null;
  const change = async (action: 'reset' | 'enable' | 'disable') => {
    setBusy(true);
    try {
      await window.api.setPlaylistSource(id, action);
      await useMediaStore.getState().fetchPlaylists();
      if (action === 'reset') onReset?.();
      useToastStore
        .getState()
        .addToast(
          action === 'reset' ? 'Automatic order restored.' : 'Sync preference saved.',
          'success'
        );
    } catch {
      useToastStore
        .getState()
        .addToast('Could not update the linked playlist. Please retry.', 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-2 text-xs text-zinc-300">
      <label className="flex items-center gap-2 cursor-pointer">
        <input
          type="checkbox"
          className="accent-red-600"
          disabled={busy}
          checked={link.autoSync}
          onChange={() => void change(link.autoSync ? 'disable' : 'enable')}
        />
        Auto-sync with Source Folder
      </label>
      <button
        type="button"
        className="text-xs font-semibold hover:text-white disabled:opacity-50"
        disabled={busy}
        onClick={() => {if(!link.manualOrder||confirm('Replace the saved custom order with Learning Order?'))void change('reset')}}
      >
        Reset to Automatic Order
      </button>
      <p className="text-zinc-400">Folder settings apply immediately.</p>
    </div>
  );
}

export function CreateStudyPlaylist({ folderId, path }: { folderId: string; path: string }) {
  const study = useProfileStore((s) => s.activeProfile?.kind === 'study');
  const linked = useMediaStore((s) =>
    s.playlists.some((p) => p.studySource?.folderId === folderId)
  );
  const [busy, setBusy] = useState(false);
  if (!study || linked) return null;
  async function create() {
    const { mediaItems, playlists, fetchPlaylists } = useMediaStore.getState();
    const root = path.replaceAll('\\', '/').replace(/\/$/, '').toLowerCase() + '/';
    const ids = new Set(
      mediaItems
        .filter((v) => v.filePath.replaceAll('\\', '/').toLowerCase().startsWith(root))
        .map((v) => v.id)
    );
    const match = playlists.find(
      (p) =>
        !p.studySource &&
        p.videos?.length === ids.size &&
        ids.size &&
        p.videos.every((x) => ids.has(x.video.id))
    );
    if (
      match &&
      !confirm(
        '“' +
          match.name +
          '” already contains these lessons. Create a separate synchronized playlist?'
      )
    )
      return;
    setBusy(true);
    try {
      await window.api.createFolderPlaylist(folderId);
      await fetchPlaylists();
      useToastStore.getState().addToast('Study playlist ready.', 'success');
    } catch {
      useToastStore.getState().addToast('Could not create playlist. Please retry.', 'error');
    } finally {
      setBusy(false);
    }
  }
  return (
    <button
      disabled={busy}
      onClick={() => void create()}
      className="text-xs font-semibold text-zinc-300 hover:text-white disabled:opacity-50"
    >
      Create Playlist
    </button>
  );
}
