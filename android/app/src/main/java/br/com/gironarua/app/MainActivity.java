package br.com.gironarua.app;

import android.content.Intent;
import android.content.res.Configuration;
import android.os.Build;
import android.os.Bundle;
import android.webkit.WebView;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(HomeWidgetPlugin.class);
        registerPlugin(ShiftRemindersPlugin.class);
        registerPlugin(AccountInstallationPlugin.class);
        super.onCreate(savedInstanceState);
        configureWebViewTheme();
        syncSystemThemeToWebView(getResources().getConfiguration());
        handleReminderIntent(getIntent());
        hideStatusBar();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleReminderIntent(intent);
    }

    @Override
    public void onResume() {
        super.onResume();
        ShiftReminderReceiver.schedule(this);
        syncSystemThemeToWebView(getResources().getConfiguration());
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        syncSystemThemeToWebView(newConfig);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideStatusBar();
    }

    private void configureWebViewTheme() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                && getBridge() != null
                && getBridge().getWebView() != null) {
            getBridge().getWebView().getSettings().setAlgorithmicDarkeningAllowed(false);
        }
    }

    private void syncSystemThemeToWebView(Configuration config) {
        if (config == null || getBridge() == null || getBridge().getWebView() == null) return;
        final boolean isDark =
            (config.uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        final WebView webView = getBridge().getWebView();
        webView.post(() -> {
            String js =
                "window.__GIRO_ANDROID_DARK__=" + isDark + ";" +
                "window.dispatchEvent(new CustomEvent('giro-system-theme-change',{detail:{dark:" + isDark + "}}));";
            webView.evaluateJavascript(js, null);
        });
    }

    private void handleReminderIntent(Intent intent) {
        if (intent == null) return;
        String tab = intent.getStringExtra(ShiftReminderReceiver.EXTRA_OPEN_TAB);
        if (tab != null && !tab.isEmpty()) {
            String subTab = intent.getStringExtra(ShiftReminderReceiver.EXTRA_OPEN_SUBTAB);
            ShiftRemindersPlugin.setPendingLaunchTarget(tab, subTab);
            intent.removeExtra(ShiftReminderReceiver.EXTRA_OPEN_TAB);
            intent.removeExtra(ShiftReminderReceiver.EXTRA_OPEN_SUBTAB);
        }
    }

    private void hideStatusBar() {
        WindowInsetsControllerCompat controller =
            WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        controller.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        controller.hide(WindowInsetsCompat.Type.statusBars());
    }
}
