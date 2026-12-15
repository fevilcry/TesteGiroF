package br.com.gironarua.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONException;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;

public class GoalWidget extends AppWidgetProvider {
    static final String STORAGE = "goal_widget";

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        updateAll(context);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        String action = intent.getAction();
        if (Intent.ACTION_DATE_CHANGED.equals(action) || Intent.ACTION_TIME_CHANGED.equals(action)
                || Intent.ACTION_TIMEZONE_CHANGED.equals(action)) {
            updateAll(context);
        }
    }

    static void updateAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        ComponentName provider = new ComponentName(context, GoalWidget.class);
        if (manager.getAppWidgetIds(provider).length == 0) return;

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.goal_widget);
        Intent launch = new Intent(context, MainActivity.class)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        views.setOnClickPendingIntent(R.id.widget_root, PendingIntent.getActivity(
            context, 0, launch, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));

        SharedPreferences store = context.getSharedPreferences(STORAGE, 0);
        String date = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
        JSONObject day = getDay(store, date);
        boolean estimated = day != null && !date.equals(store.getString("updatedOn", ""));
        String name = store.getString("name", context.getString(R.string.widget_default_name));
        int hour = Calendar.getInstance().get(Calendar.HOUR_OF_DAY);
        int greeting = hour < 5 || hour >= 18 ? R.string.widget_good_evening
            : hour < 12 ? R.string.widget_good_morning : R.string.widget_good_afternoon;

        views.setTextViewText(R.id.widget_greeting, context.getString(greeting));
        views.setTextViewText(R.id.widget_name, context.getString(R.string.widget_greeting_name, name));
        views.setTextViewText(R.id.widget_label, context.getString(
            estimated ? R.string.widget_estimated : R.string.widget_title));
        views.setTextViewText(R.id.widget_goal,
            day == null ? context.getString(R.string.widget_open_app) : day.optString("goal"));
        views.setTextViewTextSize(R.id.widget_goal, android.util.TypedValue.COMPLEX_UNIT_SP,
            day == null ? 14 : 22);

        String rodizio = day == null ? "" : day.optString("rodizio");
        views.setTextViewText(R.id.widget_rodizio, rodizio);
        views.setViewVisibility(R.id.widget_rodizio, rodizio.isEmpty() ? View.GONE : View.VISIBLE);
        int progress = day == null || estimated ? -1 : day.optInt("progress", -1);
        views.setViewVisibility(R.id.widget_progress, progress < 0 ? View.GONE : View.VISIBLE);
        if (progress >= 0) {
            views.setProgressBar(R.id.widget_progress, 100, progress, false);
        }
        String earned = day == null || estimated ? "" : day.optString("earned");
        String remaining = day == null || estimated ? "" : day.optString("remaining");
        views.setViewVisibility(R.id.widget_stats, earned.isEmpty() ? View.GONE : View.VISIBLE);
        views.setViewVisibility(R.id.widget_remaining_group, remaining.isEmpty() ? View.GONE : View.VISIBLE);
        views.setTextViewText(R.id.widget_earned, earned);
        views.setTextViewText(R.id.widget_remaining, remaining);
        manager.updateAppWidget(provider, views);
    }

    private static JSONObject getDay(SharedPreferences store, String date) {
        if (store.getLong("expiresAt", 0) <= System.currentTimeMillis()) return null;

        try {
            return new JSONObject(store.getString("days", "{}")).optJSONObject(date);
        } catch (JSONException ignored) {
            return null;
        }
    }
}
