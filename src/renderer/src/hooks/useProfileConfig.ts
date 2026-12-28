import { useMemo, useSyncExternalStore } from 'react';
import { getProfileConfig, readProfileNavigation } from '../config/profileConfig';
import type { UserProfile } from '../stores/useProfileStore';

function subscribe(refresh: () => void) {
  window.addEventListener('profile-config-updated', refresh);
  window.addEventListener('storage', refresh);
  return () => {
    window.removeEventListener('profile-config-updated', refresh);
    window.removeEventListener('storage', refresh);
  };
}

export function useProfileConfig(profile: UserProfile | null) {
  const navigation = useSyncExternalStore(subscribe, () => readProfileNavigation(profile));
  return useMemo(() => getProfileConfig(profile, navigation), [profile, navigation]);
}
