import { useState, useEffect } from 'react';
import { api } from '../services/api.js';
import { WallpaperDeviceConfig, WallpaperDeviceType } from '../types/index.js';

export type { WallpaperDeviceConfig, WallpaperDeviceType };

export const DEFAULT_DEVICE_CONFIG: WallpaperDeviceConfig = {
  posX: 50,
  posY: 50,
  scale: 1,
  fit: 'cover',
};

export interface ChatWallpaper {
  conversationId: string;
  dataUrl: string;
  overlayDim: number; // 0 to 1, default 0.65
  blur: number; // 0 to 10px, default 0
  deviceSettings?: Partial<Record<WallpaperDeviceType, WallpaperDeviceConfig>>;
  updatedAt: string;
}

export function detectWallpaperDeviceType(): WallpaperDeviceType {
  if (typeof window === 'undefined') return 'desktop';
  const w = window.innerWidth;
  if (w < 640) return 'mobile';
  if (w <= 1024) return 'tablet';
  return 'desktop';
}

export function getDeviceWallpaperConfig(
  wallpaper: ChatWallpaper | null | undefined,
  device: WallpaperDeviceType
): WallpaperDeviceConfig {
  const cfg = wallpaper?.deviceSettings?.[device];
  return {
    posX: cfg?.posX ?? DEFAULT_DEVICE_CONFIG.posX,
    posY: cfg?.posY ?? DEFAULT_DEVICE_CONFIG.posY,
    scale: cfg?.scale ?? DEFAULT_DEVICE_CONFIG.scale,
    fit: cfg?.fit ?? DEFAULT_DEVICE_CONFIG.fit,
  };
}

const STORAGE_PREFIX = 'talkcross_chat_wallpaper_';
const WALLPAPER_EVENT = 'talkcross_wallpaper_updated';

// In-memory cache for fast access and fallback if localStorage quota is reached
const memoryWallpaperCache = new Map<string, ChatWallpaper>();

/**
 * Get saved wallpaper for a conversation
 */
export function getChatWallpaper(conversationId: string): ChatWallpaper | null {
  if (!conversationId || typeof window === 'undefined') return null;

  // 1. Check in-memory cache first
  if (memoryWallpaperCache.has(conversationId)) {
    return memoryWallpaperCache.get(conversationId)!;
  }

  // 2. Check localStorage
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${conversationId}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      memoryWallpaperCache.set(conversationId, parsed);
      return parsed;
    }
  } catch (e) {
    console.warn('Failed to parse chat wallpaper from localStorage:', e);
  }

  // 3. Fallback to sessionStorage
  try {
    const rawSession = sessionStorage.getItem(`${STORAGE_PREFIX}${conversationId}`);
    if (rawSession) {
      const parsed = JSON.parse(rawSession);
      memoryWallpaperCache.set(conversationId, parsed);
      return parsed;
    }
  } catch (_) {}

  return null;
}

/**
 * Save wallpaper for a conversation locally and sync to server across devices
 */
export function saveChatWallpaper(wallpaper: ChatWallpaper, syncToServer = true): boolean {
  if (typeof window === 'undefined' || !wallpaper.conversationId) return false;

  // Store in memory cache immediately
  memoryWallpaperCache.set(wallpaper.conversationId, wallpaper);

  let saved = false;
  // Try persisting to localStorage
  try {
    localStorage.setItem(
      `${STORAGE_PREFIX}${wallpaper.conversationId}`,
      JSON.stringify(wallpaper)
    );
    saved = true;
  } catch (e) {
    console.warn('localStorage write failed (quota or restriction), falling back to sessionStorage:', e);
    try {
      sessionStorage.setItem(
        `${STORAGE_PREFIX}${wallpaper.conversationId}`,
        JSON.stringify(wallpaper)
      );
      saved = true;
    } catch (sessionErr) {
      console.warn('sessionStorage write also failed, retaining in-memory:', sessionErr);
      saved = true;
    }
  }

  // Broadcast event across components and tabs
  try {
    window.dispatchEvent(
      new CustomEvent(WALLPAPER_EVENT, {
        detail: { conversationId: wallpaper.conversationId },
      })
    );
  } catch (eventErr) {
    console.error('Failed to dispatch wallpaper event:', eventErr);
  }

  if (syncToServer) {
    api
      .saveWallpaper(wallpaper.conversationId, {
        dataUrl: wallpaper.dataUrl,
        overlayDim: wallpaper.overlayDim,
        blur: wallpaper.blur,
        deviceSettings: wallpaper.deviceSettings,
      })
      .catch((err) => {
        console.warn('Background wallpaper sync failed:', err);
      });
  }

  return saved;
}

/**
 * Remove wallpaper for a conversation locally and on server
 */
export function removeChatWallpaper(conversationId: string, syncToServer = true): void {
  if (typeof window === 'undefined') return;

  memoryWallpaperCache.delete(conversationId);

  try {
    localStorage.removeItem(`${STORAGE_PREFIX}${conversationId}`);
  } catch (e) {
    console.error('Failed to remove chat wallpaper from localStorage:', e);
  }

  try {
    sessionStorage.removeItem(`${STORAGE_PREFIX}${conversationId}`);
  } catch (_) {}

  try {
    window.dispatchEvent(
      new CustomEvent(WALLPAPER_EVENT, {
        detail: { conversationId },
      })
    );
  } catch (e) {
    console.error('Failed to dispatch wallpaper removal event:', e);
  }

  if (syncToServer) {
    api.deleteWallpaper(conversationId).catch((err) => {
      console.warn('Background wallpaper delete sync failed:', err);
    });
  }
}

/**
 * Sync all saved wallpapers from server for the signed-in user (desktop, tablet, mobile)
 */
export async function syncChatWallpapersFromServer(): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    const res = await api.getWallpapers();
    for (const wp of res.wallpapers) {
      saveChatWallpaper(
        {
          conversationId: wp.conversationId,
          dataUrl: wp.dataUrl,
          overlayDim: wp.overlayDim ?? 0.65,
          blur: wp.blur ?? 0,
          deviceSettings: wp.deviceSettings || {},
          updatedAt: wp.updatedAt,
        },
        false
      );
    }
  } catch (err) {
    console.warn('Failed to sync wallpapers from server:', err);
  }
}

export function useWallpaperDeviceType(): WallpaperDeviceType {
  const [device, setDevice] = useState<WallpaperDeviceType>(() => detectWallpaperDeviceType());

  useEffect(() => {
    const onResize = () => setDevice(detectWallpaperDeviceType());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  return device;
}

/**
 * React hook to reactively subscribe to a conversation's wallpaper
 */
export function useChatWallpaper(conversationId?: string | null): ChatWallpaper | null {
  const [wallpaper, setWallpaper] = useState<ChatWallpaper | null>(() => {
    return conversationId ? getChatWallpaper(conversationId) : null;
  });

  useEffect(() => {
    if (!conversationId) {
      setWallpaper(null);
      return;
    }

    setWallpaper(getChatWallpaper(conversationId));

    const handleUpdate = (e: Event) => {
      const customEvent = e as CustomEvent<{ conversationId?: string }>;
      if (!customEvent.detail || customEvent.detail.conversationId === conversationId) {
        setWallpaper(getChatWallpaper(conversationId));
      }
    };

    window.addEventListener(WALLPAPER_EVENT, handleUpdate);
    window.addEventListener('storage', handleUpdate);

    return () => {
      window.removeEventListener(WALLPAPER_EVENT, handleUpdate);
      window.removeEventListener('storage', handleUpdate);
    };
  }, [conversationId]);

  return wallpaper;
}
