import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Settings, Star } from 'lucide-react';
import { useProfileStore, UserProfile } from '../stores/useProfileStore';
import ProfileManagementModal from '../components/profile/ProfileManagementModal';

export default function Profiles() {
  const navigate = useNavigate();
  const { profiles, activeProfile, fetchProfiles, setActiveProfile } = useProfileStore();
  const [isModalOpen, setIsModalOpen] = useState(false);

  useEffect(() => {
    fetchProfiles();
  }, [fetchProfiles]);

  const handleSelectProfile = async (p: UserProfile) => {
    await setActiveProfile(p.id);
    navigate('/home');
  };

  return (
    <div className="min-h-screen bg-app-bg flex flex-col items-center justify-center select-none text-app-text animate-fade-in p-6">
      
      {/* Title Header */}
      <div className="text-center mb-12 space-y-2">
        <h1 className="text-4xl md:text-5xl font-sans font-extrabold tracking-wide font-outfit text-app-text">
          Select Your Workspace
        </h1>
        <p className="text-sm md:text-base text-app-text-muted max-w-md mx-auto">
          Choose a workspace to launch your personalized learning courses or entertainment catalog.
        </p>
      </div>

      {/* Profiles Cards Grid */}
      <div className="flex flex-wrap justify-center gap-6 md:gap-8 max-w-4xl px-4">
        {profiles.map((p) => {
          const isActive = activeProfile?.id === p.id;
          const nameLower = p.name.toLowerCase();
          const isStudy = nameLower.includes('study') || nameLower.includes('learn') || nameLower.includes('course') || nameLower.includes('education');
          const workspaceTag = isStudy ? 'Education Workspace' : 'Entertainment Hub';

          return (
            <div
              key={p.id}
              onClick={() => handleSelectProfile(p)}
              className="flex flex-col items-center gap-3 cursor-pointer group"
            >
              <div className={`relative w-32 h-32 md:w-40 md:h-40 rounded-3xl overflow-hidden bg-app-card flex flex-col items-center justify-center text-5xl md:text-6xl border-2 transition-all duration-300 transform group-hover:scale-105 shadow-xl ${
                isActive
                  ? 'border-accent shadow-accent/30 ring-4 ring-accent/20'
                  : 'border-app-border group-hover:border-accent shadow-black/40'
              }`}>
                {p.avatar || (isStudy ? '🎓' : '🎬')}

                {p.isDefault && (
                  <div className="absolute top-2.5 right-2.5 bg-accent text-white p-1 rounded-full shadow" title="Default Workspace">
                    <Star className="w-3.5 h-3.5 fill-current" />
                  </div>
                )}

                {isActive && (
                  <div className="absolute bottom-2.5 bg-accent text-white px-2.5 py-0.5 rounded-full text-[9px] font-extrabold uppercase tracking-widest shadow">
                    Active
                  </div>
                )}
              </div>

              <div className="text-center">
                <span className="text-app-text group-hover:text-accent font-extrabold text-base md:text-lg transition-colors block">
                  {p.name}
                </span>
                <span className="text-[11px] font-semibold text-app-text-muted block">
                  {workspaceTag}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Action Buttons */}
      <div className="flex items-center gap-4 mt-16">
        <button
          onClick={() => setIsModalOpen(true)}
          className="border border-app-border hover:border-accent text-app-text hover:text-accent px-6 py-2.5 rounded-xl text-sm font-semibold transition-all flex items-center gap-2 shadow-lg"
        >
          <Settings className="w-4 h-4 text-accent" />
          <span>MANAGE PROFILES</span>
        </button>
      </div>

      {/* Profile Management Modal */}
      <ProfileManagementModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
      />
    </div>
  );
}
