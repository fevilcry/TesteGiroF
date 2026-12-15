package br.com.gironarua.app;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.os.Build;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "HomeWidget")
public class HomeWidgetPlugin extends Plugin {
    @PluginMethod
    public void update(PluginCall call) {
        JSObject days = call.getObject("days", new JSObject());
        long expiresAt = call.getData().optLong("expiresAt", 0L);
        getContext().getSharedPreferences(GoalWidget.STORAGE, 0).edit()
            .putString("days", days.toString())
            .putString("updatedOn", call.getString("updatedOn", ""))
            .putString("name", call.getString("name", "Motorista"))
            .putLong("expiresAt", expiresAt)
            .apply();

        GoalWidget.updateAll(getContext());
        call.resolve();
    }

    @PluginMethod
    public void pin(PluginCall call) {
        AppWidgetManager manager = AppWidgetManager.getInstance(getContext());
        boolean requested = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            && manager.isRequestPinAppWidgetSupported()
            && manager.requestPinAppWidget(new ComponentName(getContext(), GoalWidget.class), null, null);

        JSObject result = new JSObject();
        result.put("requested", requested);
        call.resolve(result);
    }
}
