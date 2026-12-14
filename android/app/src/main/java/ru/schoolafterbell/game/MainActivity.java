package ru.schoolafterbell.game;

import android.app.Activity;
import android.app.AlertDialog;
import android.graphics.Color;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.CookieManager;
import android.webkit.GeolocationPermissions;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;

/** An offline host for the same single-file game distributed for browsers. */
public final class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String PATH = "/assets/index.html";
    private static final String GAME_URL = "https://" + HOST + PATH;
    private static final String GAME_FILE = "index.html";
    private static final int BACK_TIMEOUT_MS = 550;
    private static final int MAX_FALLBACK_BYTES = 16 * 1024 * 1024;
    private static final int BACKGROUND = Color.rgb(17, 20, 43);
    private static final int FOREGROUND = Color.rgb(247, 231, 205);

    private static final String CONTENT_POLICY = "default-src 'none'; script-src 'unsafe-inline'; "
            + "style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; "
            + "connect-src 'none'; frame-src 'none'; object-src 'none'; worker-src 'none'; "
            + "base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

    private static final String BACK_SCRIPT = "(function(){"
            + "try{if(typeof window.handleAndroidBack==='function') return !!window.handleAndroidBack();"
            + "if(typeof window.schoolAndroidBack==='function') return !!window.schoolAndroidBack();"
            + "var p=document.activeElement||document;"
            + "var evt=new KeyboardEvent('keydown',{key:'Escape',code:'Escape',bubbles:true,cancelable:true});"
            + "return !p.dispatchEvent(evt);}catch(e){return false;}})()";

    private final Handler main = new Handler(Looper.getMainLooper());
    private FrameLayout content;
    private WebView web;
    private AlertDialog exitPrompt;
    private boolean triedFallback;
    private boolean backInProgress;
    private static final long START_TIMEOUT_MS = 22_000L;
    private boolean activityResumed;
    private int startupTicket;
    private int backTicket;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        setVolumeControlStream(AudioManager.STREAM_MUSIC);
        content = new FrameLayout(this);
        content.setBackgroundColor(BACKGROUND);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            getWindow().setDecorFitsSystemWindows(false);
            content.setOnApplyWindowInsetsListener((view, insets) -> {
                android.graphics.Insets cutout = insets.getInsets(WindowInsets.Type.displayCutout());
                view.setPadding(cutout.left, cutout.top, cutout.right, cutout.bottom);
                return insets;
            });
        }
        setContentView(content);
        immersive();
        openGame();
    }

    private void openGame() {
        disposeWeb();
        content.removeAllViews();
        triedFallback = false;
        try {
            web = new WebView(this);
            WebView.setWebContentsDebuggingEnabled(false);
            web.setBackgroundColor(BACKGROUND);
            web.setOverScrollMode(View.OVER_SCROLL_NEVER);
            web.setHorizontalScrollBarEnabled(false);
            WebSettings settings = web.getSettings();
            settings.setJavaScriptEnabled(true);
            settings.setDomStorageEnabled(true);
            settings.setAllowFileAccess(false);
            settings.setAllowContentAccess(false);
            settings.setAllowFileAccessFromFileURLs(false);
            settings.setAllowUniversalAccessFromFileURLs(false);
            settings.setBlockNetworkLoads(true);
            settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
            settings.setGeolocationEnabled(false);
            settings.setSupportMultipleWindows(false);
            settings.setJavaScriptCanOpenWindowsAutomatically(false);
            settings.setMediaPlaybackRequiresUserGesture(true);
            CookieManager.getInstance().setAcceptCookie(false);
            CookieManager.getInstance().setAcceptThirdPartyCookies(web, false);
            web.setWebViewClient(new LocalClient());
            web.setWebChromeClient(new WebChromeClient() {
                @Override public void onPermissionRequest(PermissionRequest request) {
                    request.deny();
                }

                @Override public void onGeolocationPermissionsShowPrompt(
                        String origin, GeolocationPermissions.Callback callback) {
                    callback.invoke(origin, false, false);
                }
            });
            content.addView(web, new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            web.loadUrl(GAME_URL);
        } catch (RuntimeException unavailable) {
            showFailure(R.string.webview_unavailable);
        }
    }

    private final class LocalClient extends WebViewClient {
        @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            // A navigation is allowed only within the trusted document, including its hashes.
            return !isLocalGame(request.getUrl());
        }

        @SuppressWarnings("deprecation")
        @Override public boolean shouldOverrideUrlLoading(WebView view, String url) {
            return !isLocalGame(Uri.parse(url));
        }

        @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            if (!"GET".equals(request.getMethod()) || !isLocalGame(request.getUrl())) {
                return emptyResponse(403, "Blocked");
            }
            try {
                InputStream stream = getAssets().open(GAME_FILE);
                Map<String, String> headers = new LinkedHashMap<>();
                headers.put("Content-Security-Policy", CONTENT_POLICY);
                headers.put("X-Content-Type-Options", "nosniff");
                headers.put("Referrer-Policy", "no-referrer");
                headers.put("Cache-Control", "no-store");
                return new WebResourceResponse("text/html", "UTF-8", 200, "OK", headers, stream);
            } catch (IOException missing) {
                main.post(() -> {
                    if (web == view) showFailure(R.string.package_unavailable);
                });
                return emptyResponse(404, "Not Found");
            }
        }

        @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            if (web != view || !request.isForMainFrame() || !isLocalGame(request.getUrl())) return;
            if (triedFallback) {
                showFailure(R.string.package_unavailable);
            } else {
                // Older WebViews may enforce blockNetworkLoads before client interception.
                // This path loads the same packaged bytes without performing navigation.
                triedFallback = true;
                loadOfflineDocument(view);
            }
        }

        @Override public void onPageFinished(WebView view, String url) {
            if (web == view && isLocalGame(Uri.parse(url))) {
                int ticket = ++startupTicket;
                awaitGame(view, ticket, SystemClock.uptimeMillis() + START_TIMEOUT_MS);
            }
        }

        @Override public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            if (web == view) showFailure(R.string.renderer_unavailable);
            return true;
        }
    }

    private void syncGameForeground() {
        WebView view = web;
        if (view == null) return;
        final boolean active = activityResumed && hasWindowFocus();
        view.evaluateJavascript("if(typeof window.setSchoolNativeActive==='function'){"
                + "window.setSchoolNativeActive(" + active + ");}", null);
    }

    private void awaitGame(WebView view, int ticket, long deadline) {
        if (web != view || startupTicket != ticket || isDestroyed()) return;
        if (!activityResumed) {
            main.postDelayed(() -> awaitGame(view, ticket, SystemClock.uptimeMillis() + START_TIMEOUT_MS), 700);
            return;
        }
        view.evaluateJavascript("window.schoolReady===true", answer -> {
            if (web != view || startupTicket != ticket || isDestroyed()) return;
            if ("true".equals(answer)) {
                syncGameForeground();
            } else if (SystemClock.uptimeMillis() >= deadline && activityResumed) {
                showFailure(R.string.webview_compatibility);
            } else {
                main.postDelayed(() -> awaitGame(view, ticket, deadline), 500);
            }
        });
    }

    private void loadOfflineDocument(WebView view) {
        try (InputStream stream = getAssets().open(GAME_FILE);
             ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] chunk = new byte[16384];
            int count;
            while ((count = stream.read(chunk)) != -1) {
                if (out.size() + count > MAX_FALLBACK_BYTES) throw new IOException("HTML too large");
                out.write(chunk, 0, count);
            }
            String document = new String(out.toByteArray(), StandardCharsets.UTF_8);
            int headOpen = document.toLowerCase(Locale.ROOT).indexOf("<head");
            int headEnd = headOpen >= 0 ? document.indexOf('>', headOpen) + 1 : 0;
            if (headEnd > 0) {
                String meta = "<meta http-equiv=\"Content-Security-Policy\" content=\""
                        + CONTENT_POLICY.replace("; frame-ancestors 'none'", "") + "\">";
                document = document.substring(0, headEnd) + meta + document.substring(headEnd);
            }
            view.loadDataWithBaseURL(GAME_URL, document, "text/html", "UTF-8", GAME_URL);
        } catch (IOException missing) {
            showFailure(R.string.package_unavailable);
        }
    }

    static boolean isLocalGame(Uri uri) {
        return uri != null && "https".equals(uri.getScheme()) && HOST.equals(uri.getHost())
                && uri.getPort() == -1 && uri.getUserInfo() == null && uri.getEncodedQuery() == null
                && PATH.equals(uri.getEncodedPath());
    }

    private static WebResourceResponse emptyResponse(int status, String reason) {
        return new WebResourceResponse("text/plain", "UTF-8", status, reason, null,
                new ByteArrayInputStream(new byte[0]));
    }

    private void showFailure(int messageId) {
        if (isFinishing() || isDestroyed()) return;
        disposeWeb();
        content.removeAllViews();
        LinearLayout panel = new LinearLayout(this);
        panel.setOrientation(LinearLayout.VERTICAL);
        panel.setGravity(Gravity.CENTER_HORIZONTAL);
        int inset = dp(24);
        panel.setPadding(inset, inset, inset, inset);
        TextView message = new TextView(this);
        message.setText(messageId);
        message.setTextColor(FOREGROUND);
        message.setTextSize(18);
        message.setGravity(Gravity.CENTER);
        panel.addView(message);
        Button retry = new Button(this);
        retry.setText(R.string.retry);
        retry.setOnClickListener(v -> openGame());
        LinearLayout.LayoutParams button = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        button.topMargin = dp(16);
        panel.addView(retry, button);
        Button close = new Button(this);
        close.setText(R.string.close_game);
        close.setOnClickListener(v -> finish());
        panel.addView(close);
        content.addView(panel, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.CENTER));
    }

    @SuppressWarnings("deprecation")
    @Override public void onBackPressed() {
        if (web == null) {
            finish();
            return;
        }
        if (backInProgress || exitPrompt != null && exitPrompt.isShowing()) return;
        final WebView current = web;
        backInProgress = true;
        final int ticket = ++backTicket;
        final Runnable timeout = () -> {
            if (backInProgress && web == current && backTicket == ticket) {
                backInProgress = false;
                askToLeave();
            }
        };
        main.postDelayed(timeout, BACK_TIMEOUT_MS);
        web.evaluateJavascript(BACK_SCRIPT, answer -> {
            if (!backInProgress || web != current || backTicket != ticket) return;
            main.removeCallbacks(timeout);
            backInProgress = false;
            if (!"true".equals(answer)) askToLeave();
        });
    }

    private void askToLeave() {
        if (isFinishing() || isDestroyed()) return;
        exitPrompt = new AlertDialog.Builder(this)
                .setTitle(R.string.exit_title)
                .setMessage(R.string.exit_body)
                .setPositiveButton(R.string.close_game, (dialog, button) -> finish())
                .setNegativeButton(R.string.keep_playing, null)
                .create();
        exitPrompt.setOnDismissListener(dialog -> {
            exitPrompt = null;
            immersive();
        });
        exitPrompt.show();
    }

    @SuppressWarnings("deprecation")
    private void immersive() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            WindowInsetsController controller = getWindow().getInsetsController();
            if (controller != null) {
                controller.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                controller.hide(WindowInsets.Type.systemBars());
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                            | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION);
        }
    }

    @Override public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused && (exitPrompt == null || !exitPrompt.isShowing())) immersive();
        syncGameForeground();
    }

    @Override protected void onPause() {
        activityResumed = false;
        syncGameForeground();
        if (web != null) web.onPause();
        super.onPause();
    }

    @Override protected void onResume() {
        super.onResume();
        activityResumed = true;
        if (web != null) web.onResume();
        syncGameForeground();
    }

    @Override protected void onDestroy() {
        main.removeCallbacksAndMessages(null);
        if (exitPrompt != null) exitPrompt.dismiss();
        disposeWeb();
        super.onDestroy();
    }

    private void disposeWeb() {
        ++startupTicket;
        ++backTicket;
        if (web == null) return;
        WebView old = web;
        web = null;
        backInProgress = false;
        content.removeView(old);
        old.stopLoading();
        old.destroy();
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }
}

