package com.jassi.ai.voice

import android.content.Context
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.speech.tts.Voice
import android.util.Log
import com.jassi.ai.model.JassiLanguage
import java.util.Locale
import java.util.UUID

class JassiTextToSpeech(
    context: Context,
    private val onSpeakingStateChanged: (Boolean) -> Unit
) : TextToSpeech.OnInitListener {

    private data class PendingSpeakRequest(
        val markdownText: String,
        val language: JassiLanguage,
        val speechRate: Float,
        val volume: Float,
        val onComplete: (() -> Unit)?
    )

    private val mainHandler = Handler(Looper.getMainLooper())
    private val tts: TextToSpeech = TextToSpeech(context.applicationContext, this)
    private var isReady = false
    private var initFailed = false
    private var pendingSpeakRequest: PendingSpeakRequest? = null
    private var activeUtteranceId: String? = null
    private var activeCompletion: (() -> Unit)? = null
    private var activeWatchdog: Runnable? = null

    override fun onInit(status: Int) {
        isReady = status == TextToSpeech.SUCCESS
        initFailed = !isReady
        if (isReady) {
            tts.setSpeechRate(0.98f)
            tts.setPitch(1.07f)
            tts.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                override fun onStart(utteranceId: String?) {
                    mainHandler.post {
                        if (utteranceId == activeUtteranceId) {
                            onSpeakingStateChanged(true)
                        }
                    }
                }

                override fun onDone(utteranceId: String?) {
                    mainHandler.post { completeUtterance(utteranceId) }
                }

                @Deprecated("Deprecated in Java")
                override fun onError(utteranceId: String?) {
                    mainHandler.post { completeUtterance(utteranceId) }
                }

                override fun onError(utteranceId: String?, errorCode: Int) {
                    Log.w(TAG, "TTS utterance errorCode=$errorCode")
                    mainHandler.post { completeUtterance(utteranceId) }
                }
            })

            pendingSpeakRequest?.let { req ->
                pendingSpeakRequest = null
                speak(req.markdownText, req.language, req.speechRate, req.volume, req.onComplete)
            }
        } else {
            Log.e(TAG, "TextToSpeech initialization failed with status=$status")
            val pending = pendingSpeakRequest
            pendingSpeakRequest = null
            onSpeakingStateChanged(false)
            pending?.onComplete?.let { cb -> mainHandler.post { cb() } }
        }
    }

    fun speak(
        markdownText: String,
        language: JassiLanguage,
        speechRate: Float = 0.98f,
        volume: Float = 1.0f,
        onComplete: (() -> Unit)? = null
    ) {
        val safeVolume = volume.coerceIn(0f, 1f)
        if (initFailed || safeVolume <= 0.01f) {
            onSpeakingStateChanged(false)
            onComplete?.let { cb -> mainHandler.post { cb() } }
            return
        }

        val cleanText = cleanMarkdownForSpeech(markdownText)
        if (cleanText.isEmpty()) {
            onSpeakingStateChanged(false)
            onComplete?.let { cb -> mainHandler.post { cb() } }
            return
        }

        if (!isReady) {
            // Engine is still initializing; queue so the response still speaks once ready
            pendingSpeakRequest = PendingSpeakRequest(
                markdownText = markdownText,
                language = language,
                speechRate = speechRate,
                volume = volume,
                onComplete = onComplete
            )
            return
        }

        clearWatchdog()
        pendingSpeakRequest = null

        val safeSpeed = speechRate.coerceIn(0.7f, 1.4f)
        selectBestFemaleVoice(language)
        tts.setSpeechRate(safeSpeed)
        tts.setPitch(1.07f)

        val utteranceId = UUID.randomUUID().toString()
        activeUtteranceId = utteranceId
        activeCompletion = onComplete
        onSpeakingStateChanged(true)

        // Safety watchdog in case an OEM TTS engine drops onDone/onError
        val estimatedTimeoutMs = maxOf(6500L, ((cleanText.length * 145f) / safeSpeed).toLong())
        val watchdog = Runnable {
            if (activeUtteranceId == utteranceId) {
                Log.w(TAG, "TTS watchdog triggered after ${estimatedTimeoutMs}ms; resuming loop")
                try {
                    tts.stop()
                } catch (_: Exception) {
                }
                completeUtterance(utteranceId)
            }
        }
        activeWatchdog = watchdog
        mainHandler.postDelayed(watchdog, estimatedTimeoutMs)

        val params = Bundle().apply {
            putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, safeVolume)
        }
        val result = tts.speak(cleanText, TextToSpeech.QUEUE_FLUSH, params, utteranceId)
        if (result == TextToSpeech.ERROR) {
            Log.e(TAG, "tts.speak returned ERROR; completing utterance cleanly")
            completeUtterance(utteranceId)
        }
    }

    private fun completeUtterance(utteranceId: String?) {
        if (utteranceId != null && utteranceId != activeUtteranceId) return
        clearWatchdog()
        activeUtteranceId = null
        val completion = activeCompletion
        activeCompletion = null
        onSpeakingStateChanged(false)
        completion?.invoke()
    }

    private fun clearWatchdog() {
        activeWatchdog?.let { mainHandler.removeCallbacks(it) }
        activeWatchdog = null
    }

    fun stop() {
        clearWatchdog()
        pendingSpeakRequest = null
        activeUtteranceId = null
        activeCompletion = null
        try {
            tts.stop()
        } catch (_: Exception) {
        }
        onSpeakingStateChanged(false)
    }

    fun shutdown() {
        stop()
        try {
            tts.shutdown()
        } catch (_: Exception) {
        }
    }

    private fun selectBestFemaleVoice(language: JassiLanguage) {
        val preferredLocales = when (language) {
            JassiLanguage.HINDI -> listOf(Locale("hi", "IN"))
            JassiLanguage.NEPALI -> listOf(Locale("ne", "NP"), Locale("hi", "IN"))
            JassiLanguage.ENGLISH, JassiLanguage.AUTO -> listOf(
                Locale("en", "IN"),
                Locale.US,
                Locale.UK,
                Locale("hi", "IN")
            )
        }

        val availableVoices = try {
            tts.voices.orEmpty()
        } catch (_: Exception) {
            emptySet()
        }

        for (targetLocale in preferredLocales) {
            val matching = availableVoices.filter { v ->
                v.locale.language.equals(targetLocale.language, ignoreCase = true) &&
                    (targetLocale.country.isEmpty() ||
                        v.locale.country.equals(targetLocale.country, ignoreCase = true))
            }
            if (matching.isNotEmpty()) {
                val bestFemale = matching.maxByOrNull { scoreFemaleVoice(it) }
                if (bestFemale != null) {
                    tts.voice = bestFemale
                    tts.language = bestFemale.locale
                    return
                }
            }

            if (tts.isLanguageAvailable(targetLocale) >= TextToSpeech.LANG_AVAILABLE) {
                tts.language = targetLocale
                return
            }
        }
    }

    private fun scoreFemaleVoice(voice: Voice): Int {
        val name = voice.name.lowercase()
        var score = voice.quality

        val femaleHints = listOf(
            "female", "woman", "hia", "hie", "nea", "ena", "tpf", "sfg",
            "iob", "swara", "lekha", "aditi", "heera", "neerja", "hemkala",
            "kalpana", "aria", "jenny", "samantha"
        )
        val maleHints = listOf(
            "male", "hid", "hic", "neb", "madhur", "hemant", "prabhat",
            "ravi", "sagar", "daniel", "david", "alex", "ryan"
        )

        if (femaleHints.any { name.contains(it) }) score += 500
        if (maleHints.any { name.contains(it) }) score -= 600
        if (!voice.isNetworkConnectionRequired) score += 50

        return score
    }

    private fun cleanMarkdownForSpeech(input: String): String {
        return input
            .replace(Regex("```[\\s\\S]*?```"), " Code block omitted. ")
            .replace(Regex("`([^`]+)`"), "$1")
            .replace(Regex("\\[([^\\]]+)]\\([^)]+\\)"), "$1")
            .replace(Regex("[*_~#>]"), " ")
            .replace(Regex("\\s+"), " ")
            .trim()
    }

    companion object {
        private const val TAG = "JassiTextToSpeech"
    }
}
