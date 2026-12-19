import { registerPlugin } from '@capacitor/core';

interface ScreenBrightnessPlugin {
  setMaxBrightness(): Promise<void>;
  restoreBrightness(): Promise<void>;
}

const NativeScreenBrightness = registerPlugin<ScreenBrightnessPlugin>('ScreenBrightness');

/** Raise device window brightness to maximum for front-camera screen flash on native devices. */
export async function enableMaxScreenBrightness(plugin: ScreenBrightnessPlugin = NativeScreenBrightness): Promise<boolean> {
  try {
    await plugin.setMaxBrightness();
    return true;
  } catch {
    return false;
  }
}

/** Restore device window brightness back to the user/system setting after capture or unmount. */
export async function restoreScreenBrightness(plugin: ScreenBrightnessPlugin = NativeScreenBrightness): Promise<boolean> {
  try {
    await plugin.restoreBrightness();
    return true;
  } catch {
    return false;
  }
}
