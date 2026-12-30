package com.ziad.chills;

import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.Display;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.WebView;

import com.getcapacitor.BridgeActivity;

/**
 * The app is Capacitor's WebView with three things added:
 *
 *   - pitch black status and navigation bars, with the page laid out below
 *     them instead of under them
 *   - the display put into its highest refresh mode, so swiping can run at the
 *     screen's own rate rather than a slower one
 *   - a back button that asks the page first: close a popup, leave a page, and
 *     only when there is nothing left does the app close
 */
public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(PuzzleFilesPlugin.class);
        super.onCreate(savedInstanceState);

        Window w = getWindow();
        w.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
        w.setStatusBarColor(Color.BLACK);
        w.setNavigationBarColor(Color.BLACK);
        if (Build.VERSION.SDK_INT >= 30) {
            // the app is drawn between the bars, never behind them
            w.setDecorFitsSystemWindows(true);
        }
        if (Build.VERSION.SDK_INT >= 26) {
            // black bars with light icons
            w.getDecorView().setSystemUiVisibility(0);
        }
        highestRefreshRate();
    }

    private void highestRefreshRate() {
        try {
            WindowManager wm = getSystemService(WindowManager.class);
            if (wm == null) return;
            Display display = wm.getDefaultDisplay();
            Display.Mode best = null;
            for (Display.Mode m : display.getSupportedModes()) {
                if (best == null) { best = m; continue; }
                boolean sameSize =
                        m.getPhysicalWidth() == best.getPhysicalWidth()
                                && m.getPhysicalHeight() == best.getPhysicalHeight();
                if (sameSize && m.getRefreshRate() > best.getRefreshRate()) best = m;
            }
            if (best != null) {
                WindowManager.LayoutParams lp = getWindow().getAttributes();
                lp.preferredDisplayModeId = best.getModeId();
                getWindow().setAttributes(lp);
            }
        } catch (Throwable ignored) {
            // a device that will not do it keeps its own rate
        }
    }

    @Override
    public void onBackPressed() {
        final WebView web = bridge == null ? null : bridge.getWebView();
        if (web == null) {
            super.onBackPressed();
            return;
        }
        // The page knows whether a popup or another tab is open. If it says it
        // handled the press, the app stays. Otherwise there is nothing left to
        // go back to and the app closes.
        web.evaluateJavascript(
                "(function(){try{return (window.__pzBack && window.__pzBack())?'handled':'exit'}"
                        + "catch(e){return 'exit'}})()",
                value -> {
                    if (value != null && value.contains("handled")) return;
                    runOnUiThread(() -> finish());
                });
    }
}
