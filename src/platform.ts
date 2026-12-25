import { App } from '@capacitor/app';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { profile } from './state/save';

export const isNative = Capacitor.isNativePlatform();

/** A short vibration, if the player has it on. */
export function buzz(strong = false) {
  if (!profile.settings.vibration) return;
  if (isNative) Haptics.impact({ style: strong ? ImpactStyle.Heavy : ImpactStyle.Light }).catch(() => {});
  else if ('vibrate' in navigator) try { navigator.vibrate(strong ? 35 : 10); } catch { /* not supported */ }
}

/** Android back button: the handler returns true when it handled the press. */
export function onBack(handler: () => boolean) {
  if (!isNative) return;
  void App.addListener('backButton', () => { if (!handler()) void App.exitApp(); });
}

const Screen = registerPlugin<{ turn(o: { free: boolean }): Promise<void> }>('Screen');
/** Android: the picture turns with the phone, or stays upright. */
export function turnFreely(free: boolean) { if (isNative) void Screen.turn({ free }).catch(() => {}); }

/** Opens a link outside the game (the system browser on Android). */
export function openExternal(url: string) { window.open(url, '_blank'); }

export const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
