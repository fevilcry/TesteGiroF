package br.com.gironarua.app;

import android.Manifest;
import android.app.ActivityManager;
import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.PowerManager;

import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;

import org.json.JSONArray;
import org.json.JSONException;

import java.util.HashSet;
import java.util.Set;
import java.util.TimeZone;

public class ShiftReminderReceiver extends BroadcastReceiver {
    static final String STORAGE = "shift_reminders";
    static final String EXTRA_OPEN_TAB = "openTab";
    static final String EXTRA_OPEN_SUBTAB = "openSubTab";
    private static final String ACTION_NOTIFY = "br.com.gironarua.app.SHIFT_REMINDER";
    private static final String CHANNEL = "shift_reminders";
    private static final int REQUEST = 410;
    private static final int[] TITLES = {
        R.string.reminder_prepare_title,
        R.string.reminder_water_title,
        R.string.reminder_meal_title,
        R.string.reminder_daily_close_title
    };
    private static final int[] MESSAGES = {
        R.array.reminder_prepare_messages,
        R.array.reminder_water_messages,
        R.array.reminder_meal_messages,
        R.array.reminder_daily_close_messages
    };

    @Override
    public void onReceive(Context context, Intent intent) {
        SharedPreferences settings = store(context);
        if (ACTION_NOTIFY.equals(intent.getAction())) {
            long at = intent.getLongExtra("at", 0);
            if (at != settings.getLong("scheduledAt", 0)) return;
            long now = System.currentTimeMillis();
            int kind = intent.getIntExtra("kind", -1);
            String date = intent.getStringExtra("shiftDate");
            long until = intent.getLongExtra("until", 0);
            if (settings.getBoolean("enabled", false)
                    && kind >= 0 && kind < TITLES.length
                    && isKindEnabled(settings, kind)
                    && date != null && !date.equals(settings.getString("sentDate" + kind, ""))
                    && now >= at && now < until
                    && notificationsAllowed(context)) {
                postNotification(context, settings, kind, date, until - now);
            }
        }
        schedule(context);
    }

    static SharedPreferences store(Context context) {
        return context.getSharedPreferences(STORAGE, Context.MODE_PRIVATE);
    }

    static boolean isKindEnabled(SharedPreferences settings, int kind) {
        switch (kind) {
            case ShiftReminderPlan.PREPARE:
                return settings.getBoolean("workStartEnabled", true);
            case ShiftReminderPlan.WATER:
            case ShiftReminderPlan.MEAL:
                return settings.getBoolean("mealEnabled", true);
            case ShiftReminderPlan.DAILY_CLOSE:
                return settings.getBoolean("dailyCloseEnabled", true);
            default:
                return false;
        }
    }

    static void createChannel(Context context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                CHANNEL, context.getString(R.string.reminder_channel), NotificationManager.IMPORTANCE_DEFAULT);
            NotificationManager manager = context.getSystemService(NotificationManager.class);
            if (manager != null) {
                manager.createNotificationChannel(channel);
            }
        }
    }

    static boolean permissionGranted(Context context) {
        return Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU ||
            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS)
                == PackageManager.PERMISSION_GRANTED;
    }

    static boolean systemNotificationsEnabled(Context context) {
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        return manager != null && manager.areNotificationsEnabled();
    }

    static boolean channelEnabled(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return true;
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (manager == null) return false;
        NotificationChannel channel = manager.getNotificationChannel(CHANNEL);
        return channel == null || channel.getImportance() != NotificationManager.IMPORTANCE_NONE;
    }

    static boolean notificationsAllowed(Context context) {
        return permissionGranted(context)
            && systemNotificationsEnabled(context)
            && channelEnabled(context);
    }

    static boolean exactAllowed(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return true;
        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        return alarms != null && alarms.canScheduleExactAlarms();
    }

    static boolean ignoringBatteryOptimizations(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return true;
        PowerManager powerManager = context.getSystemService(PowerManager.class);
        return powerManager == null || powerManager.isIgnoringBatteryOptimizations(context.getPackageName());
    }

    static boolean backgroundRestricted(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) return false;
        ActivityManager activityManager = context.getSystemService(ActivityManager.class);
        return activityManager != null && activityManager.isBackgroundRestricted();
    }

    static synchronized void schedule(Context context) {
        SharedPreferences settings = store(context);
        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        if (alarms == null) return;

        Intent intent = new Intent(context, ShiftReminderReceiver.class).setAction(ACTION_NOTIFY);
        PendingIntent old = PendingIntent.getBroadcast(context, REQUEST, intent,
            PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE);
        if (old != null) {
            alarms.cancel(old);
            old.cancel();
        }
        settings.edit().remove("scheduledAt").apply();

        boolean workStartEnabled = settings.getBoolean("workStartEnabled", true);
        boolean mealEnabled = settings.getBoolean("mealEnabled", true);
        boolean dailyCloseEnabled = settings.getBoolean("dailyCloseEnabled", true);
        if (!settings.getBoolean("enabled", false)
                || (!workStartEnabled && !mealEnabled && !dailyCloseEnabled)
                || !notificationsAllowed(context)) {
            return;
        }

        String[] sentDates = {
            settings.getString("sentDate0", ""),
            settings.getString("sentDate1", ""),
            settings.getString("sentDate2", ""),
            settings.getString("sentDate3", "")
        };
        int startMinutes = settings.getInt("start", -1);
        int endMinutes = settings.getInt("end", -1);
        int dailyCloseMinutes = settings.getInt("dailyCloseTime", endMinutes);

        ShiftReminderPlan.Event next = ShiftReminderPlan.next(
            System.currentTimeMillis(),
            TimeZone.getDefault(),
            startMinutes,
            endMinutes,
            settings.getInt("weeklyDaysOff", 0),
            datesOff(settings),
            sentDates,
            workStartEnabled,
            mealEnabled,
            dailyCloseEnabled,
            dailyCloseMinutes
        );
        if (next == null) return;

        intent.putExtra("at", next.at).putExtra("until", next.until)
            .putExtra("kind", next.kind).putExtra("shiftDate", next.shiftDate);
        PendingIntent alarm = PendingIntent.getBroadcast(context, REQUEST, intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        settings.edit().putLong("scheduledAt", next.at).apply();
        if (exactAllowed(context)) {
            try {
                alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next.at, alarm);
                return;
            } catch (SecurityException ignored) {
                // Access may have been revoked just before scheduling.
            }
        }
        alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next.at, alarm);
    }

    private static Set<String> datesOff(SharedPreferences settings) {
        Set<String> dates = new HashSet<>();
        try {
            JSONArray values = new JSONArray(settings.getString("daysOffDates", "[]"));
            for (int index = 0; index < values.length(); index++) {
                String date = values.optString(index);
                if (!date.isEmpty()) dates.add(date);
            }
        } catch (JSONException ignored) {
            // The persisted list is optional.
        }
        return dates;
    }

    private static void postNotification(
        Context context, SharedPreferences settings, int kind, String date, long timeLeft
    ) {
        createChannel(context);
        String[] messages = context.getResources().getStringArray(MESSAGES[kind]);
        int index = (settings.getInt("messageIndex" + kind, -1) + 1) % messages.length;
        String message = messages[index];
        if (kind == ShiftReminderPlan.PREPARE) {
            long minutes = (timeLeft + ShiftReminderPlan.MINUTE - 1) / ShiftReminderPlan.MINUTE;
            message = message.replace("15 min", minutes + " min");
            if (minutes == 1) message = message.replace("Faltam 1 min", "Falta 1 min");
        }
        Intent open = new Intent(context, MainActivity.class)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        if (kind == ShiftReminderPlan.DAILY_CLOSE) {
            open.putExtra(EXTRA_OPEN_TAB, "launch");
            open.putExtra(EXTRA_OPEN_SUBTAB, "deliveries");
        }
        PendingIntent tap = PendingIntent.getActivity(context, REQUEST + kind, open,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        NotificationCompat.Builder notification = new NotificationCompat.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_shift_reminder)
            .setContentTitle(context.getString(TITLES[kind]))
            .setContentText(message)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(message))
            .setContentIntent(tap)
            .setAutoCancel(true)
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE);
        try {
            NotificationManager manager = context.getSystemService(NotificationManager.class);
            if (manager != null) {
                manager.notify(REQUEST + kind, notification.build());
                settings.edit().putString("sentDate" + kind, date).putInt("messageIndex" + kind, index).apply();
            }
        } catch (SecurityException ignored) {
            // Permission may have changed at the moment of delivery.
        }
    }
}
