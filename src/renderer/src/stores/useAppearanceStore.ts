import { create } from 'zustand';

export type ThemeMode = 'dark' | 'oled' | 'midnight' | 'light' | 'system';
export type RoundedCornerStyle = 'small' | 'medium' | 'large' | 'square';
export type CardStyle = 'minimal' | 'classic' | 'modern' | 'compact';
export type SidebarMode = 'compact' | 'expanded' | 'auto';
export type CardSize = 'small' | 'medium' | 'large' | 'xlarge';
export type GridDensity = 'compact' | 'comfortable' | 'spacious';
export type FontSizeOption = 'small' | 'default' | 'large' | 'xlarge';
export type ThemePreset = 'netflix' | 'plex' | 'jellyfin' | 'classic' | 'oled' | 'custom';

export interface AccentColorOption {
  name: string;
  hex: string;
}

export const PRESET_ACCENTS: AccentColorOption[] = [
  { name: 'Red', hex: '#E50914' },
  { name: 'Blue', hex: '#3B82F6' },
  { name: 'Green', hex: '#10B981' },
  { name: 'Orange', hex: '#F97316' },
  { name: 'Purple', hex: '#8B5CF6' },
  { name: 'Pink', hex: '#EC4899' },
  { name: 'Cyan', hex: '#06B6D4' },
  { name: 'Amber', hex: '#F59E0B' },
  { name: 'Gray', hex: '#6B7280' }
];

export interface AppearanceState {
  theme: ThemeMode;
  accentColor: string;
  customAccentHex: string;
  animationsEnabled: boolean;
  hoverEffectsEnabled: boolean;
  glassBlurEnabled: boolean;
  roundedCorners: RoundedCornerStyle;
  cardStyle: CardStyle;
  sidebarMode: SidebarMode;
  sidebarShowText: boolean;
  sidebarShowPlaylists: boolean;
  sidebarShowStats: boolean;
  cardSize: CardSize;
  gridDensity: GridDensity;
  fontSize: FontSizeOption;
  preset: ThemePreset;

  // Actions
  setTheme: (theme: ThemeMode) => void;
  setAccentColor: (hex: string) => void;
  setCustomAccentHex: (hex: string) => void;
  setAnimationsEnabled: (enabled: boolean) => void;
  setHoverEffectsEnabled: (enabled: boolean) => void;
  setGlassBlurEnabled: (enabled: boolean) => void;
  setRoundedCorners: (corners: RoundedCornerStyle) => void;
  setCardStyle: (style: CardStyle) => void;
  setSidebarMode: (mode: SidebarMode) => void;
  setSidebarShowText: (show: boolean) => void;
  setSidebarShowPlaylists: (show: boolean) => void;
  setSidebarShowStats: (show: boolean) => void;
  setCardSize: (size: CardSize) => void;
  setGridDensity: (density: GridDensity) => void;
  setFontSize: (size: FontSizeOption) => void;
  applyPreset: (preset: ThemePreset) => void;
  resetAppearance: () => void;
  applyDOMTokens: () => void;
}

const STORAGE_KEY = 'localflix_appearance_v2';

function hexToRgb(hex: string): string {
  const cleanHex = hex.replace('#', '');
  const bigint = parseInt(cleanHex.length === 3 ? cleanHex.split('').map(c => c + c).join('') : cleanHex, 16);
  if (isNaN(bigint)) return '229, 9, 20';
  const r = (bigint >> 16) & 255;
  const g = (bigint >> 8) & 255;
  const b = bigint & 255;
  return `${r}, ${g}, ${b}`;
}

const DEFAULT_STATE = {
  theme: 'dark' as ThemeMode,
  accentColor: '#E50914',
  customAccentHex: '#E50914',
  animationsEnabled: true,
  hoverEffectsEnabled: true,
  glassBlurEnabled: true,
  roundedCorners: 'medium' as RoundedCornerStyle,
  cardStyle: 'modern' as CardStyle,
  sidebarMode: 'expanded' as SidebarMode,
  sidebarShowText: true,
  sidebarShowPlaylists: true,
  sidebarShowStats: true,
  cardSize: 'medium' as CardSize,
  gridDensity: 'comfortable' as GridDensity,
  fontSize: 'default' as FontSizeOption,
  preset: 'classic' as ThemePreset
};

let key=STORAGE_KEY
export function switchAppearance(id:string){
 key=STORAGE_KEY+':'+id;
 useAppearanceStore.setState(getSavedState())
 useAppearanceStore.getState().applyDOMTokens()
}
function getSavedState() {
  if (typeof localStorage === 'undefined') return DEFAULT_STATE;
  try {
    const saved = localStorage.getItem(key)??localStorage.getItem(STORAGE_KEY);
    if (saved) return { ...DEFAULT_STATE, ...JSON.parse(saved) };
  } catch (err) {
    console.error('Failed to parse saved appearance state:', err);
  }
  return DEFAULT_STATE;
}

export const useAppearanceStore = create<AppearanceState>((set, get) => {
  const initialState = getSavedState();

  const updateStateAndApply = (partial: Partial<AppearanceState>) => {
    set(partial);
    const updated = get();
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, JSON.stringify({
        theme: updated.theme,
        accentColor: updated.accentColor,
        customAccentHex: updated.customAccentHex,
        animationsEnabled: updated.animationsEnabled,
        hoverEffectsEnabled: updated.hoverEffectsEnabled,
        glassBlurEnabled: updated.glassBlurEnabled,
        roundedCorners: updated.roundedCorners,
        cardStyle: updated.cardStyle,
        sidebarMode: updated.sidebarMode,
        sidebarShowText: updated.sidebarShowText,
        sidebarShowPlaylists: updated.sidebarShowPlaylists,
        sidebarShowStats: updated.sidebarShowStats,
        cardSize: updated.cardSize,
        gridDensity: updated.gridDensity,
        fontSize: updated.fontSize,
        preset: updated.preset
      }));
    }
    updated.applyDOMTokens();
  };

  return {
    ...initialState,

    setTheme: (theme) => updateStateAndApply({ theme, preset: 'custom' }),
    setAccentColor: (hex) => updateStateAndApply({ accentColor: hex, preset: 'custom' }),
    setCustomAccentHex: (hex) => updateStateAndApply({ customAccentHex: hex, accentColor: hex, preset: 'custom' }),
    setAnimationsEnabled: (enabled) => updateStateAndApply({ animationsEnabled: enabled }),
    setHoverEffectsEnabled: (enabled) => updateStateAndApply({ hoverEffectsEnabled: enabled }),
    setGlassBlurEnabled: (enabled) => updateStateAndApply({ glassBlurEnabled: enabled }),
    setRoundedCorners: (roundedCorners) => updateStateAndApply({ roundedCorners, preset: 'custom' }),
    setCardStyle: (cardStyle) => updateStateAndApply({ cardStyle }),
    setSidebarMode: (sidebarMode) => updateStateAndApply({ sidebarMode }),
    setSidebarShowText: (sidebarShowText) => updateStateAndApply({ sidebarShowText }),
    setSidebarShowPlaylists: (sidebarShowPlaylists) => updateStateAndApply({ sidebarShowPlaylists }),
    setSidebarShowStats: (sidebarShowStats) => updateStateAndApply({ sidebarShowStats }),
    setCardSize: (cardSize) => updateStateAndApply({ cardSize }),
    setGridDensity: (gridDensity) => updateStateAndApply({ gridDensity }),
    setFontSize: (fontSize) => updateStateAndApply({ fontSize }),

    applyPreset: (preset) => {
      switch (preset) {
        case 'netflix':
          updateStateAndApply({
            preset: 'netflix',
            theme: 'dark',
            accentColor: '#E50914',
            roundedCorners: 'medium',
            cardStyle: 'modern',
            fontSize: 'default'
          });
          break;
        case 'plex':
          updateStateAndApply({
            preset: 'plex',
            theme: 'dark',
            accentColor: '#F59E0B',
            roundedCorners: 'small',
            cardStyle: 'classic',
            fontSize: 'default'
          });
          break;
        case 'jellyfin':
          updateStateAndApply({
            preset: 'jellyfin',
            theme: 'midnight',
            accentColor: '#06B6D4',
            roundedCorners: 'large',
            cardStyle: 'modern',
            fontSize: 'default'
          });
          break;
        case 'oled':
          updateStateAndApply({
            preset: 'oled',
            theme: 'oled',
            accentColor: '#E50914',
            roundedCorners: 'medium',
            cardStyle: 'minimal',
            fontSize: 'default'
          });
          break;
        case 'classic':
        default:
          updateStateAndApply({
            preset: 'classic',
            theme: 'dark',
            accentColor: '#E50914',
            roundedCorners: 'medium',
            cardStyle: 'modern',
            fontSize: 'default'
          });
          break;
      }
    },

    resetAppearance: () => {
      updateStateAndApply(DEFAULT_STATE);
    },

    applyDOMTokens: () => {
      if (typeof document === 'undefined') return;
      const state = get();
      const root = document.documentElement;

      // Determine active theme mode (resolving system if needed)
      let resolvedTheme = state.theme;
      if (state.theme === 'system') {
        resolvedTheme = window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
      }

      root.setAttribute('data-theme', resolvedTheme);
      root.setAttribute('data-radius', state.roundedCorners);
      root.setAttribute('data-card-size', state.cardSize);
      root.setAttribute('data-grid-density', state.gridDensity);
      root.setAttribute('data-font-size', state.fontSize);
      root.setAttribute('data-animations', state.animationsEnabled ? 'true' : 'false');
      root.setAttribute('data-hover', state.hoverEffectsEnabled ? 'true' : 'false');
      root.setAttribute('data-blur', state.glassBlurEnabled ? 'true' : 'false');

      // Set CSS Custom Variables for Accent System
      const rgb = hexToRgb(state.accentColor);
      root.style.setProperty('--color-accent', state.accentColor);
      root.style.setProperty('--color-accent-rgb', rgb);
      root.style.setProperty('--accent', state.accentColor);
      root.style.setProperty('--accent-hover', `rgba(${rgb}, 0.85)`);
      root.style.setProperty('--accent-soft', `rgba(${rgb}, 0.15)`);
      root.style.setProperty('--accent-border', `rgba(${rgb}, 0.35)`);
      root.style.setProperty('--accent-text', state.accentColor);
      root.style.setProperty('--accent-glow', `rgba(${rgb}, 0.25)`);

      // Theme background & surface design tokens
      if (resolvedTheme === 'light') {
        root.style.setProperty('--app-bg', '#F3F4F6');
        root.style.setProperty('--app-surface', '#FFFFFF');
        root.style.setProperty('--app-surface-hover', '#F8FAFC');
        root.style.setProperty('--app-card', '#FFFFFF');
        root.style.setProperty('--app-card-hover', '#F1F5F9');
        root.style.setProperty('--app-card-border', '#E2E8F0');
        root.style.setProperty('--app-border', '#E2E8F0');
        root.style.setProperty('--app-border-subtle', '#F1F5F9');
        root.style.setProperty('--app-border-hover', '#CBD5E1');
        root.style.setProperty('--app-text', '#0F172A');
        root.style.setProperty('--app-text-secondary', '#334155');
        root.style.setProperty('--app-text-muted', '#64748B');
        root.style.setProperty('--app-text-inverse', '#FFFFFF');
        root.style.setProperty('--app-overlay', 'rgba(0, 0, 0, 0.35)');
        root.style.setProperty('--app-backdrop', 'rgba(255, 255, 255, 0.85)');

        root.style.setProperty('--hero-bg', '#FFFFFF');
        root.style.setProperty('--hero-gradient-from', 'rgba(243, 244, 246, 0.95)');
        root.style.setProperty('--hero-gradient-via', 'rgba(243, 244, 246, 0.7)');
        root.style.setProperty('--hero-gradient-to', 'transparent');

        root.style.setProperty('--card-gradient-from', 'rgba(255, 255, 255, 0.95)');
        root.style.setProperty('--card-gradient-via', 'rgba(255, 255, 255, 0.75)');
        root.style.setProperty('--card-hover-overlay', 'rgba(255, 255, 255, 0.97)');

        root.style.setProperty('--modal-bg', '#FFFFFF');
        root.style.setProperty('--modal-border', '#E2E8F0');
        root.style.setProperty('--dropdown-bg', '#FFFFFF');
        root.style.setProperty('--dropdown-border', '#E2E8F0');
        root.style.setProperty('--tooltip-bg', '#1E293B');
        root.style.setProperty('--tooltip-border', '#334155');
        root.style.setProperty('--tooltip-text', '#FFFFFF');

        root.style.setProperty('--input-bg', '#FFFFFF');
        root.style.setProperty('--input-border', '#CBD5E1');

        root.style.setProperty('--scrollbar-track', 'rgba(0, 0, 0, 0.05)');
        root.style.setProperty('--scrollbar-thumb', 'rgba(0, 0, 0, 0.2)');

        root.style.setProperty('--shadow-sm', '0 1px 3px 0 rgba(0, 0, 0, 0.08)');
        root.style.setProperty('--shadow-md', '0 4px 12px -2px rgba(0, 0, 0, 0.08)');
        root.style.setProperty('--shadow-lg', '0 12px 28px -4px rgba(0, 0, 0, 0.12)');
      } else if (resolvedTheme === 'oled') {
        root.style.setProperty('--app-bg', '#000000');
        root.style.setProperty('--app-surface', '#090909');
        root.style.setProperty('--app-surface-hover', '#121212');
        root.style.setProperty('--app-card', '#111111');
        root.style.setProperty('--app-card-hover', '#1A1A1A');
        root.style.setProperty('--app-card-border', '#222222');
        root.style.setProperty('--app-border', '#222222');
        root.style.setProperty('--app-border-subtle', '#161616');
        root.style.setProperty('--app-border-hover', '#333333');
        root.style.setProperty('--app-text', '#FFFFFF');
        root.style.setProperty('--app-text-secondary', '#D4D4D8');
        root.style.setProperty('--app-text-muted', '#888888');
        root.style.setProperty('--app-text-inverse', '#000000');
        root.style.setProperty('--app-overlay', 'rgba(0, 0, 0, 0.85)');
        root.style.setProperty('--app-backdrop', 'rgba(0, 0, 0, 0.85)');

        root.style.setProperty('--hero-bg', '#090909');
        root.style.setProperty('--hero-gradient-from', 'rgba(0, 0, 0, 0.98)');
        root.style.setProperty('--hero-gradient-via', 'rgba(0, 0, 0, 0.7)');
        root.style.setProperty('--hero-gradient-to', 'transparent');

        root.style.setProperty('--card-gradient-from', 'rgba(0, 0, 0, 0.95)');
        root.style.setProperty('--card-gradient-via', 'rgba(0, 0, 0, 0.7)');
        root.style.setProperty('--card-hover-overlay', 'rgba(10, 10, 10, 0.97)');

        root.style.setProperty('--modal-bg', '#090909');
        root.style.setProperty('--modal-border', '#222222');
        root.style.setProperty('--dropdown-bg', '#111111');
        root.style.setProperty('--dropdown-border', '#262626');
        root.style.setProperty('--tooltip-bg', '#1A1A1A');
        root.style.setProperty('--tooltip-border', '#333333');
        root.style.setProperty('--tooltip-text', '#FFFFFF');

        root.style.setProperty('--input-bg', '#111111');
        root.style.setProperty('--input-border', '#222222');

        root.style.setProperty('--scrollbar-track', 'rgba(0, 0, 0, 0.5)');
        root.style.setProperty('--scrollbar-thumb', 'rgba(255, 255, 255, 0.2)');

        root.style.setProperty('--shadow-sm', '0 1px 2px 0 rgba(0, 0, 0, 0.8)');
        root.style.setProperty('--shadow-md', '0 4px 12px 0 rgba(0, 0, 0, 0.8)');
        root.style.setProperty('--shadow-lg', '0 12px 32px 0 rgba(0, 0, 0, 0.9)');
      } else if (resolvedTheme === 'midnight') {
        root.style.setProperty('--app-bg', '#0B0F19');
        root.style.setProperty('--app-surface', '#111827');
        root.style.setProperty('--app-surface-hover', '#1F2937');
        root.style.setProperty('--app-card', '#1F2937');
        root.style.setProperty('--app-card-hover', '#374151');
        root.style.setProperty('--app-card-border', '#374151');
        root.style.setProperty('--app-border', '#374151');
        root.style.setProperty('--app-border-subtle', '#1F2937');
        root.style.setProperty('--app-border-hover', '#4B5563');
        root.style.setProperty('--app-text', '#F9FAFB');
        root.style.setProperty('--app-text-secondary', '#E5E7EB');
        root.style.setProperty('--app-text-muted', '#9CA3AF');
        root.style.setProperty('--app-text-inverse', '#0B0F19');
        root.style.setProperty('--app-overlay', 'rgba(11, 15, 25, 0.8)');
        root.style.setProperty('--app-backdrop', 'rgba(17, 24, 39, 0.85)');

        root.style.setProperty('--hero-bg', '#111827');
        root.style.setProperty('--hero-gradient-from', 'rgba(11, 15, 25, 0.95)');
        root.style.setProperty('--hero-gradient-via', 'rgba(11, 15, 25, 0.65)');
        root.style.setProperty('--hero-gradient-to', 'transparent');

        root.style.setProperty('--card-gradient-from', 'rgba(11, 15, 25, 0.95)');
        root.style.setProperty('--card-gradient-via', 'rgba(11, 15, 25, 0.7)');
        root.style.setProperty('--card-hover-overlay', 'rgba(31, 41, 55, 0.97)');

        root.style.setProperty('--modal-bg', '#111827');
        root.style.setProperty('--modal-border', '#374151');
        root.style.setProperty('--dropdown-bg', '#1F2937');
        root.style.setProperty('--dropdown-border', '#374151');
        root.style.setProperty('--tooltip-bg', '#374151');
        root.style.setProperty('--tooltip-border', '#4B5563');
        root.style.setProperty('--tooltip-text', '#F9FAFB');

        root.style.setProperty('--input-bg', '#1F2937');
        root.style.setProperty('--input-border', '#374151');

        root.style.setProperty('--scrollbar-track', 'rgba(11, 15, 25, 0.4)');
        root.style.setProperty('--scrollbar-thumb', 'rgba(255, 255, 255, 0.15)');

        root.style.setProperty('--shadow-sm', '0 1px 2px 0 rgba(0, 0, 0, 0.6)');
        root.style.setProperty('--shadow-md', '0 4px 12px 0 rgba(0, 0, 0, 0.6)');
        root.style.setProperty('--shadow-lg', '0 12px 32px 0 rgba(0, 0, 0, 0.7)');
      } else {
        /* Default Dark Theme Design Tokens */
        root.style.setProperty('--app-bg', '#0B0B0B');
        root.style.setProperty('--app-surface', '#141414');
        root.style.setProperty('--app-surface-hover', '#1E1E1E');
        root.style.setProperty('--app-card', '#1A1A1A');
        root.style.setProperty('--app-card-hover', '#242424');
        root.style.setProperty('--app-card-border', '#262626');
        root.style.setProperty('--app-border', '#262626');
        root.style.setProperty('--app-border-subtle', '#1F1F1F');
        root.style.setProperty('--app-border-hover', '#383838');
        root.style.setProperty('--app-text', '#FFFFFF');
        root.style.setProperty('--app-text-secondary', '#D4D4D8');
        root.style.setProperty('--app-text-muted', '#A1A1AA');
        root.style.setProperty('--app-text-inverse', '#0B0B0B');
        root.style.setProperty('--app-overlay', 'rgba(0, 0, 0, 0.75)');
        root.style.setProperty('--app-backdrop', 'rgba(11, 11, 11, 0.8)');

        root.style.setProperty('--hero-bg', '#141414');
        root.style.setProperty('--hero-gradient-from', 'rgba(11, 11, 11, 0.95)');
        root.style.setProperty('--hero-gradient-via', 'rgba(11, 11, 11, 0.65)');
        root.style.setProperty('--hero-gradient-to', 'transparent');

        root.style.setProperty('--card-gradient-from', 'rgba(11, 11, 11, 0.95)');
        root.style.setProperty('--card-gradient-via', 'rgba(11, 11, 11, 0.7)');
        root.style.setProperty('--card-hover-overlay', 'rgba(15, 15, 15, 0.96)');

        root.style.setProperty('--modal-bg', '#141414');
        root.style.setProperty('--modal-border', '#262626');
        root.style.setProperty('--dropdown-bg', '#181818');
        root.style.setProperty('--dropdown-border', '#2B2B2B');
        root.style.setProperty('--tooltip-bg', '#222222');
        root.style.setProperty('--tooltip-border', '#333333');
        root.style.setProperty('--tooltip-text', '#FFFFFF');

        root.style.setProperty('--input-bg', '#181818');
        root.style.setProperty('--input-border', '#2B2B2B');

        root.style.setProperty('--scrollbar-track', 'rgba(0, 0, 0, 0.2)');
        root.style.setProperty('--scrollbar-thumb', 'rgba(255, 255, 255, 0.15)');

        root.style.setProperty('--shadow-sm', '0 1px 2px 0 rgba(0, 0, 0, 0.5)');
        root.style.setProperty('--shadow-md', '0 4px 12px 0 rgba(0, 0, 0, 0.5)');
        root.style.setProperty('--shadow-lg', '0 12px 32px 0 rgba(0, 0, 0, 0.6)');
      }

      root.style.setProperty('--background', root.style.getPropertyValue('--app-bg'));
      root.style.setProperty('--surface', root.style.getPropertyValue('--app-surface'));
      root.style.setProperty('--text-primary', root.style.getPropertyValue('--app-text'));
      root.style.setProperty('--text-secondary', root.style.getPropertyValue('--app-text-muted'));

      // Font size mapping
      const fontMap: Record<FontSizeOption, string> = {
        small: '13px',
        default: '14px',
        large: '15px',
        xlarge: '16px'
      };
      root.style.setProperty('--font-base-size', fontMap[state.fontSize] || '14px');

      // Radius mapping
      const radiusMap: Record<RoundedCornerStyle, string> = {
        square: '0px',
        small: '6px',
        medium: '12px',
        large: '20px'
      };
      root.style.setProperty('--radius-card', radiusMap[state.roundedCorners] || '12px');
    }
  };
});
