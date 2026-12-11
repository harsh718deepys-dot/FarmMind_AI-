package com.example.sih_01.sync

import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.Build
import android.speech.tts.TextToSpeech
import android.webkit.JavascriptInterface
import com.example.sih_01.database.FarmMindLocalDb
import com.example.sih_01.diagnosis.LeafDiseaseAnalyzer
import org.json.JSONObject
import java.util.Locale

/**
 * Exposes native Android TFLite leaf disease inference, voice input/TTS, and SQLite offline queue via window.FarmMindAndroid.
 */
class FarmMindBridge(
    context: Context,
    private val onStartVoiceInput: ((String) -> Unit)? = null
) {

    private val appContext = context.applicationContext
    private val analyzer = LeafDiseaseAnalyzer(appContext)
    private val localDb = FarmMindLocalDb(appContext)
    private val prefs = appContext.getSharedPreferences("farmmind_persistent_session", Context.MODE_PRIVATE)
    private var ttsReady = false
    private var pendingSpeakText: String? = null
    private var pendingSpeakLang: String = "en-IN"
    private var tts: TextToSpeech? = null

    init {
        tts = TextToSpeech(appContext) { status ->
            ttsReady = (status == TextToSpeech.SUCCESS)
            if (ttsReady) {
                val queued = pendingSpeakText
                val queuedLang = pendingSpeakLang
                pendingSpeakText = null
                if (!queued.isNullOrBlank()) {
                    speakInternal(queued, queuedLang)
                }
            }
        }
    }

    private fun speakInternal(text: String, langCode: String): Boolean {
        val engine = tts ?: return false
        return try {
            val tag = langCode.ifBlank { "en-IN" }
            val locale = Locale.forLanguageTag(tag)
            val res = engine.setLanguage(locale)
            if (res == TextToSpeech.LANG_MISSING_DATA || res == TextToSpeech.LANG_NOT_SUPPORTED) {
                engine.language = Locale.forLanguageTag("en-IN")
            }
            engine.setSpeechRate(0.95f)
            engine.speak(text, TextToSpeech.QUEUE_FLUSH, null, "fm_tts_${System.currentTimeMillis()}")
            true
        } catch (_: Throwable) {
            false
        }
    }

    @JavascriptInterface
    fun analyzeLeafBase64(base64Image: String, cropHint: String?): String {
        return analyzer.analyzeBase64(base64Image, cropHint)
    }

    @JavascriptInterface
    fun saveSessionJson(json: String): Boolean {
        return try {
            prefs.edit().putString("state_json", json).commit()
        } catch (_: Throwable) {
            false
        }
    }

    @JavascriptInterface
    fun loadSessionJson(): String {
        return try {
            prefs.getString("state_json", "") ?: ""
        } catch (_: Throwable) {
            ""
        }
    }

    @JavascriptInterface
    fun enqueueOfflineOp(id: String, opType: String, payloadJson: String): Boolean {
        return try {
            localDb.enqueueOperation(id, opType, payloadJson)
            true
        } catch (_: Throwable) {
            false
        }
    }

    @JavascriptInterface
    fun getPendingSyncCount(): Int {
        return localDb.getPendingCount()
    }

    @JavascriptInterface
    fun isNetworkOnline(): Boolean {
        return try {
            val cm = appContext.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
                ?: return true
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                val network = cm.activeNetwork ?: return false
                val caps = cm.getNetworkCapabilities(network) ?: return false
                caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) &&
                    (caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) ||
                        caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) ||
                        caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) ||
                        caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN))
            } else {
                @Suppress("DEPRECATION")
                cm.activeNetworkInfo?.isConnected == true
            }
        } catch (_: Throwable) {
            true
        }
    }

    @JavascriptInterface
    fun hasNativeVoice(): Boolean = onStartVoiceInput != null

    @JavascriptInterface
    fun startNativeVoiceInput(langCode: String?): Boolean {
        val cb = onStartVoiceInput ?: return false
        cb(langCode?.takeIf { it.isNotBlank() } ?: "en-IN")
        return true
    }

    @JavascriptInterface
    fun speakText(text: String, langCode: String?): Boolean {
        val clean = text.trim()
        if (clean.isEmpty()) return false
        val tag = langCode?.takeIf { it.isNotBlank() } ?: "en-IN"
        if (!ttsReady) {
            pendingSpeakText = clean
            pendingSpeakLang = tag
            return tts != null
        }
        return speakInternal(clean, tag)
    }

    @JavascriptInterface
    fun stopSpeaking(): Boolean {
        return try {
            pendingSpeakText = null
            tts?.stop()
            true
        } catch (_: Throwable) {
            false
        }
    }

    @JavascriptInterface
    fun getDeviceInfo(): String {
        return JSONObject()
            .put("platform", "android")
            .put("sdkInt", Build.VERSION.SDK_INT)
            .put("tfliteBridge", true)
            .put("nativeVoice", hasNativeVoice())
            .put("online", isNetworkOnline())
            .toString()
    }

    fun release() {
        try {
            tts?.stop()
            tts?.shutdown()
        } catch (_: Throwable) {
            // Ignore TTS shutdown issues
        }
        tts = null
        analyzer.close()
        localDb.close()
    }
}
