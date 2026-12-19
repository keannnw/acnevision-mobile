package com.acnevision.mobile;

import android.app.Activity;
import android.view.Window;
import android.view.WindowManager;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "ScreenBrightness")
public class ScreenBrightnessPlugin extends Plugin {
    private float savedBrightness = WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE;
    private boolean hasSavedBrightness = false;

    @PluginMethod
    public void setMaxBrightness(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null) {
            call.resolve();
            return;
        }
        activity.runOnUiThread(() -> {
            Window window = activity.getWindow();
            WindowManager.LayoutParams attrs = window.getAttributes();
            if (!hasSavedBrightness) {
                savedBrightness = attrs.screenBrightness;
                hasSavedBrightness = true;
            }
            attrs.screenBrightness = WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_FULL;
            window.setAttributes(attrs);
            call.resolve();
        });
    }

    @PluginMethod
    public void restoreBrightness(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null) {
            call.resolve();
            return;
        }
        activity.runOnUiThread(() -> {
            Window window = activity.getWindow();
            WindowManager.LayoutParams attrs = window.getAttributes();
            attrs.screenBrightness = hasSavedBrightness
                ? savedBrightness
                : WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE;
            hasSavedBrightness = false;
            window.setAttributes(attrs);
            call.resolve();
        });
    }
}
