package shop.variedadesdandy.inventario;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.text.TextUtils;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import java.util.Locale;

/**
 * Variedades Dandy · Inventario
 * ---------------------------------------------------------------
 * Capa nativa muy liviana alrededor de https://variedadesdandy.shop/admin/.
 *
 * - Carga el panel de inventario dentro de un WebView.
 * - Solo las direcciones del panel (/admin/...) se quedan dentro de la app;
 *   cualquier otro enlace (la tienda, WhatsApp, etc.) se abre en el navegador.
 * - Permite elegir fotos de la galería para subir productos.
 * - El botón «atrás» de Android primero le pregunta a la página
 *   (window.__handleBack) si debe cerrar un formulario, una hoja o un diálogo.
 * - Muestra barra de progreso, pantalla de marca al abrir y aviso si no hay
 *   conexión, con botón para reintentar.
 *
 * No guarda nada propio: los datos y el código de acceso viven en la web
 * (localStorage del WebView) y en GitHub.
 */
public class MainActivity extends Activity {

    private static final String START_URL = "https://variedadesdandy.shop/admin/";
    private static final String ADMIN_HOST = "variedadesdandy.shop";
    private static final int REQ_FILE = 1001;

    private static final int WINE = Color.parseColor("#600D31");
    private static final int PINK = Color.parseColor("#DE0F53");
    private static final int CREAM = Color.parseColor("#FBF5F7");
    private static final int GRAY = Color.parseColor("#484848");

    private WebView webView;
    private ProgressBar progressBar;
    private LinearLayout errorView;
    private LinearLayout splashView;
    private boolean webRevealed = false;
    private ValueCallback<Uri[]> filePathCallback;

    /* ------------------------------------------------------------------ */
    /* Ciclo de vida                                                       */
    /* ------------------------------------------------------------------ */

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        Window window = getWindow();
        window.setStatusBarColor(WINE);
        window.setNavigationBarColor(WINE);

        buildUi();

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState);
        } else {
            webView.loadUrl(START_URL);
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (webView != null) {
            webView.saveState(outState);
        }
    }

    @Override
    protected void onDestroy() {
        if (filePathCallback != null) {
            filePathCallback.onReceiveValue(null);
            filePathCallback = null;
        }
        if (webView != null) {
            webView.stopLoading();
            webView.setWebChromeClient(null);
            webView.setWebViewClient(null);
            ViewGroup parent = (ViewGroup) webView.getParent();
            if (parent != null) parent.removeView(webView);
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    /* ------------------------------------------------------------------ */
    /* Interfaz construida por código (sin XML de layout)                  */
    /* ------------------------------------------------------------------ */

    private int dp(int value) {
        return Math.round(TypedValue.applyDimension(
                TypedValue.COMPLEX_UNIT_DIP, value, getResources().getDisplayMetrics()));
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void buildUi() {
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(CREAM);

        webView = new WebView(this);
        webView.setBackgroundColor(CREAM);
        webView.setVisibility(View.INVISIBLE);
        webView.setOverScrollMode(View.OVER_SCROLL_IF_CONTENT_SCROLLS);
        root.addView(webView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT));

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true);
        settings.setGeolocationEnabled(false);
        settings.setSaveFormData(false);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setMediaPlaybackRequiresUserGesture(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            webView.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
        }
        WebView.setWebContentsDebuggingEnabled(false);

        webView.setWebViewClient(new AdminClient());
        webView.setWebChromeClient(new AdminChrome());

        // Barra de progreso fina en la parte superior.
        progressBar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progressBar.setMax(100);
        progressBar.setProgressTintList(ColorStateList.valueOf(PINK));
        progressBar.setBackgroundColor(Color.TRANSPARENT);
        FrameLayout.LayoutParams progressLp = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(3), Gravity.TOP);
        root.addView(progressBar, progressLp);

        // Pantalla de error (sin conexión / no se pudo cargar).
        errorView = buildErrorView();
        errorView.setVisibility(View.GONE);
        root.addView(errorView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT));

        // Pantalla de marca mientras abre la primera vez.
        splashView = buildSplashView();
        root.addView(splashView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT));

        setContentView(root);
    }

    private LinearLayout buildErrorView() {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setBackgroundColor(CREAM);
        box.setPadding(dp(28), dp(28), dp(28), dp(28));
        box.setClickable(true);
        box.setFocusable(true);

        TextView mark = new TextView(this);
        mark.setText("D");
        mark.setTextColor(PINK);
        mark.setTextSize(TypedValue.COMPLEX_UNIT_SP, 54);
        mark.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        mark.setGravity(Gravity.CENTER);
        mark.setBackground(rounded(Color.WHITE, dp(22), 0, Color.TRANSPARENT));
        int markSize = dp(88);
        LinearLayout.LayoutParams markLp = new LinearLayout.LayoutParams(markSize, markSize);
        markLp.bottomMargin = dp(22);
        box.addView(mark, markLp);

        TextView title = new TextView(this);
        title.setText("No se pudo abrir el inventario");
        title.setTextColor(WINE);
        title.setTextSize(TypedValue.COMPLEX_UNIT_SP, 21);
        title.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        title.setGravity(Gravity.CENTER);
        box.addView(title);

        TextView text = new TextView(this);
        text.setText("Revisa que el teléfono tenga internet e inténtalo de nuevo. "
                + "Los productos ya guardados no se pierden.");
        text.setTextColor(GRAY);
        text.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        text.setGravity(Gravity.CENTER);
        text.setLineSpacing(dp(4), 1f);
        LinearLayout.LayoutParams textLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        textLp.topMargin = dp(10);
        textLp.bottomMargin = dp(24);
        box.addView(text, textLp);

        Button retry = new Button(this);
        retry.setText("Reintentar");
        retry.setAllCaps(false);
        retry.setTextColor(Color.WHITE);
        retry.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16);
        retry.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        retry.setBackground(rounded(PINK, dp(14), 0, Color.TRANSPARENT));
        retry.setPadding(dp(30), dp(14), dp(30), dp(14));
        retry.setMinHeight(dp(50));
        retry.setStateListAnimator(null);
        retry.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                showSplash();
                progressBar.setVisibility(View.VISIBLE);
                progressBar.setProgress(0);
                String current = webView.getUrl();
                if (!TextUtils.isEmpty(current)) {
                    webView.reload();
                } else {
                    webView.loadUrl(START_URL);
                }
            }
        });
        box.addView(retry, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT));

        return box;
    }

    private LinearLayout buildSplashView() {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setBackgroundColor(WINE);
        box.setClickable(true);
        box.setFocusable(true);

        TextView brand = new TextView(this);
        brand.setText("Variedades Dandy");
        brand.setTextColor(Color.WHITE);
        brand.setTextSize(TypedValue.COMPLEX_UNIT_SP, 27);
        brand.setTypeface(Typeface.create("serif", Typeface.BOLD));
        brand.setGravity(Gravity.CENTER);
        box.addView(brand);

        TextView sub = new TextView(this);
        sub.setText("Inventario");
        sub.setTextColor(Color.parseColor("#F9C9D9"));
        sub.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        sub.setLetterSpacing(0.12f);
        sub.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams subLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        subLp.topMargin = dp(6);
        box.addView(sub, subLp);

        ProgressBar spinner = new ProgressBar(this);
        spinner.setIndeterminate(true);
        spinner.setIndeterminateTintList(ColorStateList.valueOf(Color.parseColor("#F9C9D9")));
        LinearLayout.LayoutParams spinLp = new LinearLayout.LayoutParams(dp(34), dp(34));
        spinLp.topMargin = dp(26);
        box.addView(spinner, spinLp);

        return box;
    }

    private GradientDrawable rounded(int fill, int radius, int strokeWidth, int strokeColor) {
        GradientDrawable shape = new GradientDrawable();
        shape.setColor(fill);
        shape.setCornerRadius(radius);
        if (strokeWidth > 0) shape.setStroke(strokeWidth, strokeColor);
        return shape;
    }

    private void showSplash() {
        splashView.setVisibility(View.VISIBLE);
        errorView.setVisibility(View.GONE);
    }

    private void hideSplash() {
        splashView.setVisibility(View.GONE);
    }

    private void revealWeb() {
        if (!webRevealed) {
            webRevealed = true;
            webView.setVisibility(View.VISIBLE);
        }
        hideSplash();
        errorView.setVisibility(View.GONE);
    }

    private void showErrorPage() {
        errorView.setVisibility(View.VISIBLE);
        splashView.setVisibility(View.GONE);
        progressBar.setVisibility(View.GONE);
    }

    /* ------------------------------------------------------------------ */
    /* Navegación dentro del WebView                                       */
    /* ------------------------------------------------------------------ */

    private class AdminClient extends WebViewClient {

        @Override
        @SuppressWarnings("deprecation")
        public boolean shouldOverrideUrlLoading(WebView view, String url) {
            return handleUrl(url == null ? null : Uri.parse(url));
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            return handleUrl(request == null ? null : request.getUrl());
        }

        @Override
        public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
            progressBar.setVisibility(View.VISIBLE);
            progressBar.setProgress(Math.max(progressBar.getProgress(), 5));
        }

        @Override
        public void onPageCommitVisible(WebView view, String url) {
            revealWeb();
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            progressBar.setVisibility(View.GONE);
            progressBar.setProgress(100);
            revealWeb();
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            if (request != null && request.isForMainFrame()) {
                showErrorPage();
            }
        }

        @Override
        @SuppressWarnings("deprecation")
        public void onReceivedError(WebView view, int errorCode, String description, String failingUrl) {
            // En Android 6+ la versión con WebResourceRequest es la que se usa;
            // esto cubre por si acaso el arranque falla antes de tener URL.
            if (view.getUrl() == null || view.getUrl().equals(failingUrl)) {
                showErrorPage();
            }
        }
    }

    /**
     * Decide si una URL se queda en la app o se abre fuera.
     * Solo https://variedadesdandy.shop/admin(/*) se queda dentro.
     */
    private boolean handleUrl(Uri uri) {
        if (uri == null) return true;
        String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(Locale.ROOT);
        String host = uri.getHost() == null ? "" : uri.getHost().toLowerCase(Locale.ROOT);
        String path = uri.getPath() == null ? "" : uri.getPath();

        if ("http".equals(scheme) || "https".equals(scheme)) {
            boolean sameHost = host.equals(ADMIN_HOST) || host.equals("www." + ADMIN_HOST);
            boolean adminPath = path.equals("/admin") || path.startsWith("/admin/");
            if ("https".equals(scheme) && sameHost && adminPath) {
                return false; // se queda en el WebView
            }
            openExternal(uri);
            return true;
        }

        if ("about".equals(scheme) || "javascript".equals(scheme)
                || "data".equals(scheme) || "blob".equals(scheme)) {
            return false;
        }

        openExternal(uri);
        return true;
    }

    private void openExternal(Uri uri) {
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, uri);
            intent.addCategory(Intent.CATEGORY_BROWSABLE);
            startActivity(intent);
        } catch (ActivityNotFoundException | SecurityException error) {
            Toast.makeText(this, "No se pudo abrir ese enlace.", Toast.LENGTH_SHORT).show();
        }
    }

    /* ------------------------------------------------------------------ */
    /* Chrome: progreso y selector de fotos                                */
    /* ------------------------------------------------------------------ */

    private class AdminChrome extends WebChromeClient {

        @Override
        public void onProgressChanged(WebView view, int newProgress) {
            if (newProgress >= 100) {
                progressBar.setProgress(100);
                progressBar.setVisibility(View.GONE);
            } else {
                progressBar.setVisibility(View.VISIBLE);
                progressBar.setProgress(newProgress);
            }
        }

        @Override
        public boolean onShowFileChooser(WebView view,
                                         ValueCallback<Uri[]> callback,
                                         FileChooserParams params) {
            if (filePathCallback != null) {
                filePathCallback.onReceiveValue(null);
            }
            filePathCallback = callback;

            Intent pick = new Intent(Intent.ACTION_GET_CONTENT);
            pick.addCategory(Intent.CATEGORY_OPENABLE);
            pick.setType("image/*");
            if (params != null && params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE) {
                pick.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
            }

            try {
                startActivityForResult(Intent.createChooser(pick, "Elegir foto"), REQ_FILE);
                return true;
            } catch (ActivityNotFoundException error) {
                filePathCallback = null;
                callback.onReceiveValue(null);
                Toast.makeText(MainActivity.this,
                        "No hay una app de galería disponible en este teléfono.",
                        Toast.LENGTH_SHORT).show();
                return false;
            }
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == REQ_FILE) {
            if (filePathCallback == null) return;
            Uri[] results = null;
            if (resultCode == RESULT_OK && data != null) {
                if (data.getData() != null) {
                    results = new Uri[]{data.getData()};
                } else if (data.getClipData() != null && data.getClipData().getItemCount() > 0) {
                    int count = data.getClipData().getItemCount();
                    results = new Uri[count];
                    for (int i = 0; i < count; i++) {
                        results[i] = data.getClipData().getItemAt(i).getUri();
                    }
                }
            }
            filePathCallback.onReceiveValue(results);
            filePathCallback = null;
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    /* ------------------------------------------------------------------ */
    /* Botón atrás                                                         */
    /* ------------------------------------------------------------------ */

    @Override
    public void onBackPressed() {
        if (webView == null) {
            super.onBackPressed();
            return;
        }
        if (errorView.getVisibility() == View.VISIBLE) {
            if (webView.canGoBack()) webView.goBack();
            else super.onBackPressed();
            return;
        }
        webView.evaluateJavascript(
                "(function(){try{return !!(window.__handleBack && window.__handleBack());}catch(e){return false;}})()",
                new ValueCallback<String>() {
                    @Override
                    public void onReceiveValue(String value) {
                        if ("true".equals(value)) return; // la página ya lo resolvió
                        if (webView != null && webView.canGoBack()) {
                            webView.goBack();
                        } else {
                            finish();
                        }
                    }
                });
    }
}
