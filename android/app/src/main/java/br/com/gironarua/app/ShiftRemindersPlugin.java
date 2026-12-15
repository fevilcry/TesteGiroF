package br.com.gironarua.app;

import android.Manifest;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import org.json.JSONArray;

import java.lang.ref.WeakReference;

@CapacitorPlugin(name = "ShiftReminders", permissions = {
    @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS })
})
public class ShiftRemindersPlugin extends Plugin {
    private static final Object LAUNCH_LOCK = new Object();
    private static WeakReference<ShiftRemindersPlugin> activePlugin = new WeakReference<>(null);
    private static String pendingOpenTab = null;
    private static String pendingOpenSubTab = null;

    @Override
    public void load() {
        super.load();
        synchronized (LAUNCH_LOCK) {
            activePlugin = new WeakReference<>(this);
        }
    }

    static void setPendingLaunchTarget(String tab, String subTab) {
        if (tab == null || tab.isEmpty()) return;
        ShiftRemindersPlugin plugin;
        synchronized (LAUNCH_LOCK) {
            pendingOpenTab = tab;
            pendingOpenSubTab = subTab;
            plugin = activePlugin.get();
        }
        if (plugin != null) {
            JSObject payload = new JSObject();
            payload.put("tab", tab);
            if (subTab != null && !subTab.isEmpty()) {
                payload.put("subTab", subTab);
            }
            plugin.notifyListeners("reminderOpened", payload);
        }
    }

    @PluginMethod
    public void consumeLaunchTarget(PluginCall call) {
        JSObject result = new JSObject();
        synchronized (LAUNCH_LOCK) {
            if (pendingOpenTab != null && !pendingOpenTab.isEmpty()) {
                result.put("tab", pendingOpenTab);
                if (pendingOpenSubTab != null && !pendingOpenSubTab.isEmpty()) {
                    result.put("subTab", pendingOpenSubTab);
                }
            }
            pendingOpenTab = null;
            pendingOpenSubTab = null;
        }
        call.resolve(result);
    }

    @PluginMethod
    public void configure(PluginCall call) {
        JSONArray dates = call.getData().optJSONArray("daysOffDates");
        SharedPreferences prefs = ShiftReminderReceiver.store(getContext());
        SharedPreferences.Editor editor = prefs.edit()
            .putInt("start", call.getInt("start", -1))
            .putInt("end", call.getInt("end", -1))
            .putInt("weeklyDaysOff", call.getInt("weeklyDaysOff", 0))
            .putString("daysOffDates", dates == null ? "[]" : dates.toString());

        if (call.getData().has("workStartEnabled")) {
            editor.putBoolean("workStartEnabled", Boolean.TRUE.equals(call.getBoolean("workStartEnabled", true)));
        }
        if (call.getData().has("mealEnabled")) {
            editor.putBoolean("mealEnabled", Boolean.TRUE.equals(call.getBoolean("mealEnabled", true)));
        }
        if (call.getData().has("dailyCloseEnabled")) {
            editor.putBoolean("dailyCloseEnabled", Boolean.TRUE.equals(call.getBoolean("dailyCloseEnabled", true)));
        }
        if (call.getData().has("dailyCloseTime")) {
            editor.putInt("dailyCloseTime", call.getInt("dailyCloseTime", -1));
        }

        editor.apply();
        ShiftReminderReceiver.schedule(getContext());
        call.resolve();
    }

    @PluginMethod
    public void status(PluginCall call) {
        call.resolve(status());
    }

    @PluginMethod
    public void setEnabled(PluginCall call) {
        PermissionState permission = getPermissionState("notifications");
        if (Boolean.TRUE.equals(call.getBoolean("enabled")) &&
                Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
                (permission == PermissionState.PROMPT || permission == PermissionState.PROMPT_WITH_RATIONALE)) {
            requestPermissionForAlias("notifications", call, "notificationPermission");
            return;
        }
        applyEnabled(call);
    }

    @PluginMethod
    public void requestNotificationPermission(PluginCall call) {
        PermissionState permission = getPermissionState("notifications");
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
                (permission == PermissionState.PROMPT || permission == PermissionState.PROMPT_WITH_RATIONALE)) {
            requestPermissionForAlias("notifications", call, "notificationPermissionOnly");
            return;
        }
        ShiftReminderReceiver.createChannel(getContext());
        ShiftReminderReceiver.schedule(getContext());
        call.resolve(status());
    }

    @PermissionCallback
    private void notificationPermission(PluginCall call) {
        applyEnabled(call);
    }

    @PermissionCallback
    private void notificationPermissionOnly(PluginCall call) {
        ShiftReminderReceiver.createChannel(getContext());
        ShiftReminderReceiver.schedule(getContext());
        call.resolve(status());
    }

    @PluginMethod
    public void openSettings(PluginCall call) {
        String permission = call.getString("permission", "");
        Intent intent;
        if ("exact".equals(permission) && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            intent = new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, appUri());
        } else if ("battery".equals(permission) && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            intent = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
        } else if ("notifications".equals(permission) && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                .putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName());
        } else {
            intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, appUri());
        }
        try {
            getActivity().startActivity(intent);
            call.resolve();
        } catch (android.content.ActivityNotFoundException e) {
            try {
                getActivity().startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, appUri()));
                call.resolve();
            } catch (android.content.ActivityNotFoundException fallbackError) {
                call.reject("Configurações indisponíveis neste aparelho.");
            }
        }
    }

    private Uri appUri() {
        return Uri.parse("package:" + getContext().getPackageName());
    }

    private void applyEnabled(PluginCall call) {
        boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled"));
        if (enabled) ShiftReminderReceiver.createChannel(getContext());
        ShiftReminderReceiver.store(getContext()).edit()
            .putBoolean("enabled", enabled).apply();
        ShiftReminderReceiver.schedule(getContext());
        call.resolve(status());
    }

    private JSObject status() {
        SharedPreferences prefs = ShiftReminderReceiver.store(getContext());
        JSObject device = new JSObject();
        device.put("manufacturer", Build.MANUFACTURER != null ? Build.MANUFACTURER : "Android");
        device.put("brand", Build.BRAND != null ? Build.BRAND : "Android");
        device.put("model", Build.MODEL != null ? Build.MODEL : "Celular Android");
        device.put("sdkInt", Build.VERSION.SDK_INT);
        device.put("platform", "android");

        JSObject status = new JSObject();
        status.put("enabled", prefs.getBoolean("enabled", false));
        status.put("allowed", ShiftReminderReceiver.notificationsAllowed(getContext()));
        status.put("permissionGranted", ShiftReminderReceiver.permissionGranted(getContext()));
        status.put("notificationsEnabled", ShiftReminderReceiver.systemNotificationsEnabled(getContext()));
        status.put("channelEnabled", ShiftReminderReceiver.channelEnabled(getContext()));
        status.put("exact", ShiftReminderReceiver.exactAllowed(getContext()));
        status.put("ignoringBatteryOptimizations", ShiftReminderReceiver.ignoringBatteryOptimizations(getContext()));
        status.put("backgroundRestricted", ShiftReminderReceiver.backgroundRestricted(getContext()));
        status.put("workStartEnabled", prefs.getBoolean("workStartEnabled", true));
        status.put("mealEnabled", prefs.getBoolean("mealEnabled", true));
        status.put("dailyCloseEnabled", prefs.getBoolean("dailyCloseEnabled", true));
        status.put("dailyCloseTimeMinutes", prefs.getInt("dailyCloseTime", prefs.getInt("end", 18 * 60)));
        status.put("device", device);
        return status;
    }
}
