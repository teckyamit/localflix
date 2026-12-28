import React, { useState, useEffect } from 'react';
import { X, Plus, Edit2, Trash2, Check, Star, User, FolderOpen } from 'lucide-react';
import { useProfileStore, UserProfile } from '../../stores/useProfileStore';

interface ProfileManagementModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const PRESET_AVATARS = ['📚', '🎬', '🎧', '🎮', '💻', '🎨', '🔬', '🏆', '🍿', '🚀'];

export const ProfileManagementModal: React.FC<ProfileManagementModalProps> = ({ isOpen, onClose }) => {
  const {
    profiles,
    activeProfile,
    fetchProfiles,
    createProfile,
    updateProfile,
    deleteProfile,
    setDefaultProfile,
    setActiveProfile,
  } = useProfileStore();

  const [mode, setMode] = useState<'list' | 'create' | 'edit'>('list');
  const [selectedProfile, setSelectedProfile] = useState<UserProfile | null>(null);

  // Form fields
  const [name, setName] = useState('');
  const [kind,setKind]=useState<'study'|'entertainment'>('study');
  const [avatar, setAvatar] = useState('📚');
  const [isDefault, setIsDefault] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      fetchProfiles();
      setMode('list');
      setError(null);
    }
  }, [isOpen, fetchProfiles]);

  if (!isOpen) return null;

  const handleOpenCreate = () => {
    setName('');
    setAvatar('📚');
    setIsDefault(false);
    setError(null);
    setMode('create');
  };

  const handleOpenEdit = (p: UserProfile) => {
    setSelectedProfile(p);
    setName(p.name);
    setAvatar(p.avatar || '📚');
    setIsDefault(p.isDefault);
    setError(null);
    setMode('edit');
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Profile name is required');
      return;
    }
    const created = await createProfile(name.trim(), avatar, isDefault,undefined,kind);
    if (created) {
      setMode('list');
    }
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProfile || !name.trim()) {
      setError('Profile name is required');
      return;
    }
    await updateProfile(selectedProfile.id, {
      name: name.trim(),
      avatar,
      isDefault,
    });
    setMode('list');
  };

  const handleDelete = async (p: UserProfile) => {
    if (profiles.length <= 1) {
      setError('Cannot delete the only remaining profile');
      return;
    }
    if (confirm(`Are you sure you want to delete profile "${p.name}" and its independent media catalog?`)) {
      await deleteProfile(p.id);
    }
  };

  const handleSelectActive = async (p: UserProfile) => {
    await setActiveProfile(p.id);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/80 backdrop-blur-md animate-fade-in p-4">
      <div className="w-full max-w-lg bg-zinc-900 border border-zinc-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] text-white">
        
        {/* Header */}
        <div className="p-5 border-b border-zinc-800 flex items-center justify-between bg-zinc-950/50">
          <div className="flex items-center gap-2.5">
            <User className="w-5 h-5 text-red-500" />
            <h3 className="text-lg font-bold font-outfit">
              {mode === 'list' && 'Manage Purpose Profiles'}
              {mode === 'create' && 'Create New Profile'}
              {mode === 'edit' && 'Edit Profile'}
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-zinc-400 hover:text-white rounded-lg hover:bg-zinc-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto space-y-4">
          {error && (
            <div className="p-3 bg-red-950/60 border border-red-800/60 rounded-xl text-xs text-red-300 font-medium">
              {error}
            </div>
          )}

          {mode === 'list' ? (
            <div className="space-y-4">
              <p className="text-xs text-zinc-400">
                Each purpose profile maintains a 100% independent media library, scanned folders, history, playlists, and statistics.
              </p>

              <div className="space-y-2.5">
                {profiles.map((p) => {
                  const isActive = activeProfile?.id === p.id;
                  const folderCount = p.folders ? p.folders.length : 0;
                  return (
                    <div
                      key={p.id}
                      className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 transition-all ${
                        isActive
                          ? 'bg-red-950/30 border-red-600/50 shadow-md shadow-red-950/30'
                          : 'bg-zinc-950/60 border-zinc-800/80 hover:border-zinc-700'
                      }`}
                    >
                      <div
                        onClick={() => handleSelectActive(p)}
                        className="flex items-center gap-3.5 flex-1 min-w-0 cursor-pointer"
                      >
                        <div className="w-11 h-11 rounded-xl bg-zinc-800 flex items-center justify-center text-2xl flex-shrink-0 border border-zinc-700">
                          {p.avatar || '📚'}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-sm truncate">{p.name}</span>
                            {p.isDefault && (
                              <span className="text-[10px] bg-red-950/80 border border-red-800/60 text-red-400 px-2 py-0.5 rounded-md font-bold uppercase tracking-wider">
                                Default
                              </span>
                            )}
                            {isActive && (
                              <span className="text-[10px] bg-zinc-800 text-zinc-300 px-2 py-0.5 rounded-md font-bold uppercase tracking-wider">
                                Active
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-zinc-400 mt-0.5 flex items-center gap-1">
                            <FolderOpen className="w-3 h-3 text-red-500" />
                            <span>{folderCount} Scanned Folder{folderCount !== 1 ? 's' : ''} owned</span>
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        {!p.isDefault && (
                          <button
                            onClick={() => setDefaultProfile(p.id)}
                            className="p-2 text-zinc-400 hover:text-yellow-400 hover:bg-zinc-800 rounded-lg transition-colors"
                            title="Set as Default Profile"
                          >
                            <Star className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          onClick={() => handleOpenEdit(p)}
                          className="p-2 text-zinc-400 hover:text-white hover:bg-zinc-800 rounded-lg transition-colors"
                          title="Edit Profile"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        {profiles.length > 1 && (
                          <button
                            onClick={() => handleDelete(p)}
                            className="p-2 text-zinc-400 hover:text-red-400 hover:bg-zinc-800 rounded-lg transition-colors"
                            title="Delete Profile"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <button
                onClick={handleOpenCreate}
                className="w-full py-3 px-4 bg-zinc-800 hover:bg-zinc-700 text-white font-bold text-sm rounded-xl transition-all flex items-center justify-center gap-2 border border-zinc-700 mt-2"
              >
                <Plus className="w-4 h-4 text-red-500" />
                <span>Create New Profile</span>
              </button>
            </div>
          ) : (
            <form onSubmit={mode === 'create' ? handleCreateSubmit : handleEditSubmit} className="space-y-5">
              <div className="space-y-2">
                {mode==='create'&&<label className="block text-white">Experience <select className="rounded bg-zinc-800 p-2" value={kind} onChange={e=>{const study=e.target.value==='study';setKind(study?'study':'entertainment');setAvatar(study?'📚':'🎬')}}><option value="study">Study</option><option value="entertainment">Entertainment</option></select></label>}
                <label className="text-xs font-semibold text-zinc-300 uppercase tracking-wider">Profile Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Study, Entertainment, Coding, Movies"
                  className="w-full px-4 py-2.5 bg-zinc-950 border border-zinc-800 rounded-xl text-sm text-white focus:outline-none focus:border-red-600 transition-colors"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-zinc-300 uppercase tracking-wider">Choose Avatar / Icon</label>
                <div className="flex flex-wrap gap-2.5 p-3 bg-zinc-950 border border-zinc-800 rounded-xl">
                  {PRESET_AVATARS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => setAvatar(emoji)}
                      className={`w-10 h-10 rounded-lg flex items-center justify-center text-xl transition-all ${
                        avatar === emoji
                          ? 'bg-red-600/20 border-2 border-red-500 scale-110 shadow-md shadow-red-600/30'
                          : 'bg-zinc-900 border border-zinc-800 hover:bg-zinc-800'
                      }`}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-3 pt-1">
                <input
                  type="checkbox"
                  id="isDefaultCheck"
                  checked={isDefault}
                  onChange={(e) => setIsDefault(e.target.checked)}
                  className="w-4 h-4 accent-red-600 rounded cursor-pointer"
                />
                <label htmlFor="isDefaultCheck" className="text-sm font-medium text-zinc-300 cursor-pointer">
                  Set as Default Profile on app startup
                </label>
              </div>

              <div className="flex items-center gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setMode('list')}
                  className="flex-1 py-2.5 px-4 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-semibold text-sm rounded-xl transition-colors border border-zinc-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 px-4 bg-red-600 hover:bg-red-500 text-white font-bold text-sm rounded-xl transition-colors flex items-center justify-center gap-2 shadow-lg shadow-red-600/30"
                >
                  <Check className="w-4 h-4" />
                  <span>{mode === 'create' ? 'Create Profile' : 'Save Changes'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

export default ProfileManagementModal;
