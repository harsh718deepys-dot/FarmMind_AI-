package com.example.sih_01

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Color
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.Uri
import android.os.Bundle
import android.provider.MediaStore
import android.speech.RecognizerIntent
import android.util.Log
import android.view.View
import android.view.ViewGroup
import android.webkit.ConsoleMessage
import android.webkit.CookieManager
import android.webkit.GeolocationPermissions
import android.webkit.PermissionRequest
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.LinearLayout
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.webkit.WebViewAssetLoader
import com.example.sih_01.sync.FarmMindBridge
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private lateinit var nativeBridge: FarmMindBridge
    private var connectivityManager: ConnectivityManager? = null
    private var networkCallback: ConnectivityManager.NetworkCallback? = null
    private var filePathCallback: ValueCallback<Array<Uri>>? = null
    private var pendingCameraUri: Uri? = null
    private var pendingCameraFilePath: String? = null
    private var launchChooserAfterCamPerm = false

    private val sessionPrefs by lazy {
        getSharedPreferences("farmmind_persistent_session", Context.MODE_PRIVATE)
    }

    private val fileChooserLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            val uris = extractResultUris(result.resultCode, result.data)
            filePathCallback?.onReceiveValue(uris)
            filePathCallback = null
            pendingCameraUri = null
            pendingCameraFilePath = null
        }

    private val cameraPermLauncher =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { _ ->
            if (launchChooserAfterCamPerm) {
                launchChooserAfterCamPerm = false
                launchCameraAndGalleryChooser()
            }
        }

    private val permissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { _ -> }

    private val voiceRecognitionLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            val spoken = if (result.resultCode == Activity.RESULT_OK) {
                result.data
                    ?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)
                    ?.firstOrNull()
                    ?.trim()
                    .orEmpty()
            } else {
                ""
            }
            if (spoken.isNotEmpty()) {
                val safeText = JSONObject.quote(spoken)
                runOnUiThread {
                    webView.evaluateJavascript(
                        "window.dispatchEvent(new CustomEvent('farmmind:voice-result', { detail: { text: $safeText } }));",
                        null
                    )
                }
            } else {
                val reason = if (result.resultCode == Activity.RESULT_CANCELED) "cancelled" else "No speech detected. Please try speaking again."
                val safeErr = JSONObject.quote(reason)
                runOnUiThread {
                    webView.evaluateJavascript(
                        "window.dispatchEvent(new CustomEvent('farmmind:voice-error', { detail: { error: $safeErr } }));",
                        null
                    )
                }
            }
        }

    private fun launchNativeVoiceRecognition(langCode: String) {
        val tag = langCode.ifBlank { "en-IN" }
        runOnUiThread {
            try {
                val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                    putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                    putExtra(RecognizerIntent.EXTRA_LANGUAGE, tag)
                    putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, tag)
                    putExtra(RecognizerIntent.EXTRA_ONLY_RETURN_LANGUAGE_PREFERENCE, tag)
                    putExtra(RecognizerIntent.EXTRA_PROMPT, "Speak your farming question...")
                }
                voiceRecognitionLauncher.launch(intent)
            } catch (_: ActivityNotFoundException) {
                val errJson = JSONObject.quote("Voice input app not available on this device. Please enable Google Speech Services.")
                webView.evaluateJavascript(
                    "window.dispatchEvent(new CustomEvent('farmmind:voice-error', { detail: { error: $errJson } }));",
                    null
                )
            } catch (t: Throwable) {
                val errJson = JSONObject.quote(t.message ?: "Unable to start voice recognition.")
                webView.evaluateJavascript(
                    "window.dispatchEvent(new CustomEvent('farmmind:voice-error', { detail: { error: $errJson } }));",
                    null
                )
            }
        }
    }

    private fun extractResultUris(resultCode: Int, data: Intent?): Array<Uri>? {
        if (resultCode != Activity.RESULT_OK) return null

        // 1. Standard gallery pick / multi-select clipData
        val clip = data?.clipData
        if (clip != null && clip.itemCount > 0) {
            val list = (0 until clip.itemCount).mapNotNull { clip.getItemAt(it).uri }
            if (list.isNotEmpty()) return list.toTypedArray()
        }

        data?.data?.let { return arrayOf(it) }

        WebChromeClient.FileChooserParams.parseResult(resultCode, data)?.let {
            if (it.isNotEmpty()) return it
        }

        // 2. Camera full-res file written via EXTRA_OUTPUT FileProvider URI
        val camFile = pendingCameraFilePath?.let { File(it) }
        val camUri = pendingCameraUri
        if (camUri != null && camFile != null && camFile.exists() && camFile.length() > 0L) {
            return arrayOf(camUri)
        }

        // 3. Fallback if OEM camera only returned an inline Bitmap in extras["data"]
        @Suppress("DEPRECATION")
        val thumbBitmap = data?.extras?.get("data") as? Bitmap
        if (thumbBitmap != null) {
            try {
                val outDir = File(cacheDir, "camera_photos").apply { mkdirs() }
                val thumbFile = File(outDir, "thumb_${System.currentTimeMillis()}.jpg")
                FileOutputStream(thumbFile).use { fos ->
                    thumbBitmap.compress(Bitmap.CompressFormat.JPEG, 92, fos)
                }
                val thumbUri = FileProvider.getUriForFile(this, "$packageName.fileprovider", thumbFile)
                return arrayOf(thumbUri)
            } catch (_: Throwable) {
                // Ignore fallback failure
            }
        }

        return null
    }

    private fun createCameraOutputUri(): Uri? {
        return try {
            val photoDir = File(cacheDir, "camera_photos").apply { mkdirs() }
            val photoFile = File(photoDir, "leaf_${System.currentTimeMillis()}.jpg")
            pendingCameraFilePath = photoFile.absolutePath
            FileProvider.getUriForFile(this, "$packageName.fileprovider", photoFile)
        } catch (t: Throwable) {
            Log.e("FarmMindCamera", "Failed to create camera output URI", t)
            null
        }
    }

    private fun launchCameraAndGalleryChooser() {
        val galleryIntent = Intent(Intent.ACTION_GET_CONTENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = "image/*"
        }

        val hasCamPerm = ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
        val extraIntents = mutableListOf<Intent>()

        if (hasCamPerm) {
            val outUri = createCameraOutputUri()
            pendingCameraUri = outUri
            val cameraIntent = Intent(MediaStore.ACTION_IMAGE_CAPTURE).apply {
                if (outUri != null) {
                    putExtra(MediaStore.EXTRA_OUTPUT, outUri)
                    clipData = ClipData.newUri(contentResolver, "Captured Leaf", outUri)
                    addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION)
                }
            }
            if (cameraIntent.resolveActivity(packageManager) != null) {
                extraIntents.add(cameraIntent)
            }
        }

        val chooser = Intent(Intent.ACTION_CHOOSER).apply {
            putExtra(Intent.EXTRA_INTENT, galleryIntent)
            putExtra(Intent.EXTRA_TITLE, "Capture or Pick Leaf Photo")
            if (extraIntents.isNotEmpty()) {
                putExtra(Intent.EXTRA_INITIAL_INTENTS, extraIntents.toTypedArray())
            }
        }

        try {
            fileChooserLauncher.launch(chooser)
        } catch (t: Throwable) {
            Log.e("FarmMindCamera", "Failed to launch chooser", t)
            filePathCallback?.onReceiveValue(null)
            filePathCallback = null
            pendingCameraUri = null
            pendingCameraFilePath = null
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        if (savedInstanceState != null) {
            pendingCameraFilePath = savedInstanceState.getString("pending_cam_path")
            val savedUriStr = savedInstanceState.getString("pending_cam_uri")
            pendingCameraUri = if (!savedUriStr.isNullOrEmpty()) Uri.parse(savedUriStr) else null
        }

        WebView.setWebContentsDebuggingEnabled(true)

        val topBarBg = View(this).apply {
            setBackgroundColor(Color.parseColor("#183E2B"))
        }
        val bottomBarBg = View(this).apply {
            setBackgroundColor(Color.WHITE)
        }
        val rootContainer = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.WHITE)
        }
        webView = WebView(this).apply {
            setBackgroundColor(Color.WHITE)
        }
        rootContainer.addView(topBarBg, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0))
        rootContainer.addView(webView, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))
        rootContainer.addView(bottomBarBg, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0))
        setContentView(rootContainer)

        WindowInsetsControllerCompat(window, rootContainer).apply {
            isAppearanceLightStatusBars = false
            isAppearanceLightNavigationBars = true
        }
        ViewCompat.setOnApplyWindowInsetsListener(rootContainer) { view, insets ->
            val safeInsets = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
            )
            topBarBg.layoutParams = (topBarBg.layoutParams as LinearLayout.LayoutParams).apply {
                height = safeInsets.top
            }
            bottomBarBg.layoutParams = (bottomBarBg.layoutParams as LinearLayout.LayoutParams).apply {
                height = safeInsets.bottom
            }
            view.setPadding(safeInsets.left, 0, safeInsets.right, 0)
            insets
        }
        ViewCompat.requestApplyInsets(rootContainer)

        nativeBridge = FarmMindBridge(this) { langCode ->
            launchNativeVoiceRecognition(langCode)
        }
        webView.addJavascriptInterface(nativeBridge, "FarmMindAndroid")

        requestRuntimePermissions()

        val webSettings: WebSettings = webView.settings
        webSettings.javaScriptEnabled = true
        webSettings.domStorageEnabled = true
        webSettings.cacheMode = WebSettings.LOAD_NO_CACHE
        webSettings.allowFileAccess = true
        webSettings.allowContentAccess = true
        webSettings.useWideViewPort = true
        webSettings.loadWithOverviewMode = true
        webSettings.mediaPlaybackRequiresUserGesture = false
        webSettings.setGeolocationEnabled(true)
        webSettings.mixedContentMode = WebSettings.MIXED_CONTENT_ALWAYS_ALLOW

        val assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        webView.webChromeClient = object : WebChromeClient() {
            override fun onGeolocationPermissionsShowPrompt(
                origin: String?,
                callback: GeolocationPermissions.Callback?
            ) {
                callback?.invoke(origin, true, false)
            }

            override fun onPermissionRequest(request: PermissionRequest?) {
                runOnUiThread {
                    request?.grant(request.resources)
                }
            }

            override fun onConsoleMessage(consoleMessage: ConsoleMessage): Boolean {
                Log.d("WebViewConsole", "${consoleMessage.message()} -- From line ${consoleMessage.lineNumber()} of ${consoleMessage.sourceId()}")
                return true
            }

            override fun onShowFileChooser(
                webView: WebView?,
                filePathCallback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {
                this@MainActivity.filePathCallback?.onReceiveValue(null)
                this@MainActivity.filePathCallback = filePathCallback

                val hasCamPerm = ContextCompat.checkSelfPermission(
                    this@MainActivity,
                    Manifest.permission.CAMERA
                ) == PackageManager.PERMISSION_GRANTED

                if (!hasCamPerm) {
                    launchChooserAfterCamPerm = true
                    cameraPermLauncher.launch(Manifest.permission.CAMERA)
                } else {
                    launchCameraAndGalleryChooser()
                }
                return true
            }
        }

        webView.webViewClient = object : WebViewClient() {
            private fun handleExternalNavigation(uri: Uri): Boolean {
                val url = uri.toString()
                val scheme = uri.scheme?.lowercase().orEmpty()
                val host = uri.host?.lowercase().orEmpty()

                if (host == "appassets.androidplatform.net") {
                    return false
                }

                if (scheme == "intent") {
                    return try {
                        val intent = Intent.parseUri(url, Intent.URI_INTENT_SCHEME).apply {
                            addCategory(Intent.CATEGORY_BROWSABLE)
                            component = null
                            selector = null
                        }
                        try {
                            startActivity(intent)
                            true
                        } catch (_: Throwable) {
                            val fallbackUrl = intent.getStringExtra("browser_fallback_url")
                            if (!fallbackUrl.isNullOrBlank()) {
                                startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(fallbackUrl)))
                            }
                            true
                        }
                    } catch (t: Throwable) {
                        Log.w("FarmMindNav", "Unable to launch intent URI: $url", t)
                        true
                    }
                }

                if (scheme == "tel") {
                    return try {
                        startActivity(Intent(Intent.ACTION_DIAL, uri))
                        true
                    } catch (t: Throwable) {
                        Log.w("FarmMindNav", "Unable to dial URI: $url", t)
                        true
                    }
                }

                if (scheme in setOf("http", "https", "geo", "mailto", "sms", "whatsapp")) {
                    return try {
                        startActivity(Intent(Intent.ACTION_VIEW, uri))
                        true
                    } catch (t: Throwable) {
                        Log.w("FarmMindNav", "Unable to open external URI: $url", t)
                        true
                    }
                }

                return false
            }

            override fun shouldOverrideUrlLoading(
                view: WebView,
                request: WebResourceRequest
            ): Boolean {
                return handleExternalNavigation(request.url)
            }

            @Deprecated("Deprecated in Java")
            override fun shouldOverrideUrlLoading(view: WebView, url: String): Boolean {
                return handleExternalNavigation(Uri.parse(url))
            }

            override fun shouldInterceptRequest(
                view: WebView,
                request: WebResourceRequest
            ): WebResourceResponse? {
                return assetLoader.shouldInterceptRequest(request.url)
            }

            @Deprecated("Deprecated in Java", ReplaceWith("assetLoader.shouldInterceptRequest(Uri.parse(url))"))
            override fun shouldInterceptRequest(
                view: WebView,
                url: String
            ): WebResourceResponse? {
                return assetLoader.shouldInterceptRequest(Uri.parse(url))
            }

            override fun doUpdateVisitedHistory(view: WebView?, url: String?, isReload: Boolean) {
                super.doUpdateVisitedHistory(view, url, isReload)
                if (!url.isNullOrBlank() && url.startsWith("https://appassets.androidplatform.net/")) {
                    sessionPrefs.edit().putString("last_url", url).apply()
                }
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                syncWebViewConnectivity()
            }
        }

        registerConnectivityMonitor()
        syncWebViewConnectivity()

        val restored = if (savedInstanceState != null) webView.restoreState(savedInstanceState) != null else false
        if (!restored) {
            val savedSession = sessionPrefs.getString("state_json", "").orEmpty()
            val lastUrl = sessionPrefs.getString("last_url", "").orEmpty()
            val startUrl = if (
                savedSession.contains("\"currentUser\":{") &&
                lastUrl.startsWith("https://appassets.androidplatform.net/")
            ) {
                lastUrl
            } else {
                "https://appassets.androidplatform.net/index.html"
            }
            webView.loadUrl(startUrl)
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (this@MainActivity::webView.isInitialized && webView.canGoBack()) {
                    webView.goBack()
                } else {
                    isEnabled = false
                    onBackPressedDispatcher.onBackPressed()
                }
            }
        })
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        if (this::webView.isInitialized) {
            webView.saveState(outState)
        }
        pendingCameraFilePath?.let { outState.putString("pending_cam_path", it) }
        pendingCameraUri?.let { outState.putString("pending_cam_uri", it.toString()) }
    }

    override fun onResume() {
        super.onResume()
        syncWebViewConnectivity()
    }

    override fun onPause() {
        super.onPause()
        try {
            CookieManager.getInstance().flush()
        } catch (_: Throwable) {
            // Ignore cookie flush errors
        }
    }

    private fun syncWebViewConnectivity() {
        if (!this::webView.isInitialized || !this::nativeBridge.isInitialized) return
        val online = nativeBridge.isNetworkOnline()
        runOnUiThread {
            try {
                webView.setNetworkAvailable(online)
                webView.evaluateJavascript(
                    "window.dispatchEvent(new CustomEvent('farmmind:connectivity', { detail: { online: $online } }));",
                    null
                )
            } catch (_: Throwable) {
                // Ignore WebView disposal races
            }
        }
    }

    private fun registerConnectivityMonitor() {
        try {
            val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager ?: return
            connectivityManager = cm
            val callback = object : ConnectivityManager.NetworkCallback() {
                override fun onAvailable(network: Network) {
                    syncWebViewConnectivity()
                }

                override fun onLost(network: Network) {
                    syncWebViewConnectivity()
                }

                override fun onCapabilitiesChanged(network: Network, networkCapabilities: NetworkCapabilities) {
                    syncWebViewConnectivity()
                }
            }
            networkCallback = callback
            cm.registerDefaultNetworkCallback(callback)
        } catch (t: Throwable) {
            Log.w("FarmMindNet", "Failed to register network callback", t)
        }
    }

    private fun requestRuntimePermissions() {
        val needed = listOf(
            Manifest.permission.CAMERA,
            Manifest.permission.ACCESS_FINE_LOCATION,
            Manifest.permission.RECORD_AUDIO
        ).filter {
            ContextCompat.checkSelfPermission(this, it) != PackageManager.PERMISSION_GRANTED
        }
        if (needed.isNotEmpty()) {
            permissionLauncher.launch(needed.toTypedArray())
        }
    }

    override fun onDestroy() {
        try {
            val cb = networkCallback
            if (cb != null) {
                connectivityManager?.unregisterNetworkCallback(cb)
            }
        } catch (_: Throwable) {
            // Ignore unregister errors
        }
        networkCallback = null
        nativeBridge.release()
        super.onDestroy()
    }
}
