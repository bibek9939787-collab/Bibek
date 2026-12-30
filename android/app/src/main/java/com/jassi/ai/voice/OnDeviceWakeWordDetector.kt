package com.jassi.ai.voice

import android.content.Context
import android.content.Intent
import android.media.AudioManager
import android.media.ToneGenerator
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import com.jassi.ai.model.JassiLanguage

class OnDeviceWakeWordDetector(
    private val context: Context
) : WakeWordDetector {

    override val wakePhrase: String = "Hey Jassi"

    private val mainHandler = Handler(Looper.getMainLooper())
    private var speechRecognizer: SpeechRecognizer? = null
    private var isStopped = true
    private var activeMode: Mode = Mode.NONE
    private var awaitingCommandAfterWake = false
    private var currentLanguage: JassiLanguage = JassiLanguage.AUTO
    private var lastPartialTranscript: String = ""
    private var forceStandardRecognizerFallback = false

    private var wakeCallback: ((String?) -> Unit)? = null
    private var directCallback: ((String) -> Unit)? = null
    private var interimCallback: ((String) -> Unit)? = null
    private var audioLevelCallback: ((Float) -> Unit)? = null
    private var errorCallback: ((String, Boolean) -> Unit)? = null

    private enum class Mode {
        NONE,
        WAKE_STANDBY,
        DIRECT_CAPTURE
    }

    override fun startWakeStandby(
        language: JassiLanguage,
        onWakeDetected: (inlineCommand: String?) -> Unit,
        onInterimTranscript: (String) -> Unit,
        onAudioLevelChanged: (Float) -> Unit,
        onError: (String, Boolean) -> Unit
    ) {
        mainHandler.post {
            cleanupRecognizer()
            isStopped = false
            activeMode = Mode.WAKE_STANDBY
            awaitingCommandAfterWake = false
            lastPartialTranscript = ""
            currentLanguage = language
            wakeCallback = onWakeDetected
            directCallback = null
            interimCallback = onInterimTranscript
            audioLevelCallback = onAudioLevelChanged
            errorCallback = onError
            launchRecognizer(preferOnDevice = !forceStandardRecognizerFallback)
        }
    }

    override fun startDirectCapture(
        language: JassiLanguage,
        onFinalTranscript: (String) -> Unit,
        onInterimTranscript: (String) -> Unit,
        onAudioLevelChanged: (Float) -> Unit,
        onError: (String, Boolean) -> Unit
    ) {
        mainHandler.post {
            cleanupRecognizer()
            isStopped = false
            activeMode = Mode.DIRECT_CAPTURE
            awaitingCommandAfterWake = false
            lastPartialTranscript = ""
            currentLanguage = language
            directCallback = onFinalTranscript
            wakeCallback = null
            interimCallback = onInterimTranscript
            audioLevelCallback = onAudioLevelChanged
            errorCallback = onError
            launchRecognizer(preferOnDevice = false)
        }
    }

    override fun stopImmediately() {
        isStopped = true
        activeMode = Mode.NONE
        awaitingCommandAfterWake = false
        lastPartialTranscript = ""
        wakeCallback = null
        directCallback = null
        interimCallback = null
        mainHandler.removeCallbacksAndMessages(null)
        mainHandler.post {
            cleanupRecognizer()
            audioLevelCallback?.invoke(0f)
        }
    }

    private fun launchRecognizer(preferOnDevice: Boolean) {
        if (isStopped || activeMode == Mode.NONE) return

        lastPartialTranscript = ""
        val recognizer = createBestRecognizer(preferOnDevice)
        if (recognizer == null) {
            isStopped = true
            activeMode = Mode.NONE
            errorCallback?.invoke(
                "Speech recognition service is not available on this device.",
                true
            )
            return
        }

        speechRecognizer = recognizer
        recognizer.setRecognitionListener(object : RecognitionListener {
            override fun onReadyForSpeech(params: Bundle?) = Unit
            override fun onBeginningOfSpeech() = Unit

            override fun onRmsChanged(rmsdB: Float) {
                if (isStopped) return
                // Android SpeechRecognizer rmsdB typically ranges from -2 to 10+
                val normalized = ((rmsdB + 2f) / 12f).coerceIn(0f, 1f)
                audioLevelCallback?.invoke(normalized)
            }

            override fun onBufferReceived(buffer: ByteArray?) = Unit

            override fun onEndOfSpeech() {
                audioLevelCallback?.invoke(0f)
            }

            override fun onError(error: Int) {
                audioLevelCallback?.invoke(0f)
                if (isStopped) return

                when (error) {
                    SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> {
                        isStopped = true
                        activeMode = Mode.NONE
                        errorCallback?.invoke(
                            "Microphone permission is required to listen.",
                            true
                        )
                    }
                    SpeechRecognizer.ERROR_AUDIO -> {
                        isStopped = true
                        activeMode = Mode.NONE
                        errorCallback?.invoke(
                            "Microphone hardware is busy or unavailable.",
                            true
                        )
                    }
                    SpeechRecognizer.ERROR_NO_MATCH,
                    SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> {
                        if (activeMode == Mode.WAKE_STANDBY) {
                            scheduleWakeRestart()
                        } else {
                            val recoveredPartial = lastPartialTranscript.trim()
                            lastPartialTranscript = ""
                            interimCallback?.invoke("")
                            isStopped = true
                            activeMode = Mode.NONE
                            cleanupRecognizer()
                            if (recoveredPartial.length >= 2) {
                                directCallback?.invoke(recoveredPartial)
                            } else {
                                errorCallback?.invoke(
                                    "No speech detected. Tap the orb to speak again.",
                                    false
                                )
                            }
                        }
                    }
                    SpeechRecognizer.ERROR_NETWORK,
                    SpeechRecognizer.ERROR_NETWORK_TIMEOUT -> {
                        if (activeMode == Mode.WAKE_STANDBY) {
                            scheduleWakeRestart(1000L)
                        } else {
                            isStopped = true
                            activeMode = Mode.NONE
                            errorCallback?.invoke(
                                "Speech recognition network error. Please check your connection.",
                                false
                            )
                        }
                    }
                    SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED,
                    SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE,
                    SpeechRecognizer.ERROR_CLIENT -> {
                        if (activeMode == Mode.WAKE_STANDBY) {
                            forceStandardRecognizerFallback = true
                            scheduleWakeRestart(350L)
                        } else {
                            val recoveredPartial = lastPartialTranscript.trim()
                            lastPartialTranscript = ""
                            interimCallback?.invoke("")
                            isStopped = true
                            activeMode = Mode.NONE
                            cleanupRecognizer()
                            if (recoveredPartial.length >= 2) {
                                directCallback?.invoke(recoveredPartial)
                            } else {
                                errorCallback?.invoke(
                                    "Speech recognizer busy (code $error). Retrying...",
                                    false
                                )
                            }
                        }
                    }
                    else -> {
                        if (activeMode == Mode.WAKE_STANDBY) {
                            scheduleWakeRestart(600L)
                        } else {
                            isStopped = true
                            activeMode = Mode.NONE
                            errorCallback?.invoke(
                                "Voice recognition stopped (code $error).",
                                false
                            )
                        }
                    }
                }
            }

            override fun onResults(results: Bundle?) {
                audioLevelCallback?.invoke(0f)
                if (isStopped) return

                val matches =
                    results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                val finalText = matches?.firstOrNull()?.trim().orEmpty()
                val transcript = finalText.ifEmpty { lastPartialTranscript.trim() }
                lastPartialTranscript = ""

                if (activeMode == Mode.DIRECT_CAPTURE) {
                    interimCallback?.invoke("")
                    isStopped = true
                    activeMode = Mode.NONE
                    cleanupRecognizer()
                    if (transcript.isNotEmpty()) {
                        directCallback?.invoke(transcript)
                    } else {
                        errorCallback?.invoke(
                            "No speech recognized. Please try again.",
                            false
                        )
                    }
                    return
                }

                // WAKE_STANDBY mode
                if (transcript.isNotEmpty()) {
                    if (awaitingCommandAfterWake) {
                        awaitingCommandAfterWake = false
                        interimCallback?.invoke("")
                        val parsed = extractWakeCommand(transcript)
                        val query = if (parsed.matched && parsed.command.isNotEmpty()) {
                            parsed.command
                        } else {
                            transcript
                        }
                        isStopped = true
                        cleanupRecognizer()
                        wakeCallback?.invoke(query)
                        return
                    }

                    val parsed = extractWakeCommand(transcript)
                    if (parsed.matched) {
                        playWakeTone()
                        if (parsed.command.isNotEmpty()) {
                            interimCallback?.invoke("")
                            isStopped = true
                            cleanupRecognizer()
                            wakeCallback?.invoke(parsed.command)
                        } else {
                            awaitingCommandAfterWake = true
                            interimCallback?.invoke("Listening for your command, Boss...")
                            wakeCallback?.invoke(null)
                            scheduleWakeRestart(150L)
                        }
                        return
                    }
                }

                scheduleWakeRestart()
            }

            override fun onPartialResults(partialResults: Bundle?) {
                if (isStopped) return
                val partial = partialResults
                    ?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                    ?.firstOrNull()
                    ?.trim()
                    .orEmpty()
                if (partial.isEmpty()) return

                lastPartialTranscript = partial
                if (activeMode == Mode.DIRECT_CAPTURE || awaitingCommandAfterWake) {
                    interimCallback?.invoke(partial)
                }
            }

            override fun onEvent(eventType: Int, params: Bundle?) = Unit
        })

        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(
                RecognizerIntent.EXTRA_LANGUAGE_MODEL,
                RecognizerIntent.LANGUAGE_MODEL_FREE_FORM
            )
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, currentLanguage.speechLocaleTag)
            putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
            putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
            if (preferOnDevice && !forceStandardRecognizerFallback) {
                putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true)
            }
        }

        try {
            recognizer.startListening(intent)
        } catch (_: Exception) {
            if (activeMode == Mode.WAKE_STANDBY) {
                scheduleWakeRestart(800L)
            } else {
                isStopped = true
                activeMode = Mode.NONE
                errorCallback?.invoke("Failed to start microphone speech recognizer.", true)
            }
        }
    }

    private fun scheduleWakeRestart(delayMs: Long = 250L) {
        if (isStopped || activeMode != Mode.WAKE_STANDBY) return
        mainHandler.postDelayed({
            if (!isStopped && activeMode == Mode.WAKE_STANDBY) {
                cleanupRecognizer()
                launchRecognizer(preferOnDevice = !forceStandardRecognizerFallback)
            }
        }, delayMs)
    }

    private fun createBestRecognizer(preferOnDevice: Boolean): SpeechRecognizer? {
        if (preferOnDevice &&
            !forceStandardRecognizerFallback &&
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
            SpeechRecognizer.isOnDeviceRecognitionAvailable(context)
        ) {
            return SpeechRecognizer.createOnDeviceSpeechRecognizer(context)
        }
        if (SpeechRecognizer.isRecognitionAvailable(context)) {
            return SpeechRecognizer.createSpeechRecognizer(context)
        }
        return null
    }

    private fun cleanupRecognizer() {
        speechRecognizer?.let { rec ->
            try {
                rec.cancel()
            } catch (_: Exception) {
            }
            try {
                rec.destroy()
            } catch (_: Exception) {
            }
        }
        speechRecognizer = null
    }

    private fun playWakeTone() {
        try {
            val tone = ToneGenerator(AudioManager.STREAM_MUSIC, 70)
            tone.startTone(ToneGenerator.TONE_PROP_BEEP, 140)
            mainHandler.postDelayed({ tone.release() }, 250L)
        } catch (_: Exception) {
        }
    }

    private data class WakeParseResult(val matched: Boolean, val command: String)

    private fun extractWakeCommand(transcript: String): WakeParseResult {
        val wakeRegex = Regex(
            pattern = "(?:hey|hi|ok|okay|hello|हे|ओके)\\s+(?:jassi|jessie|jacy|jasi|jassy|jc|chassi|जस्सी|जसी)[\\s,!.?:;]*(.*)",
            option = RegexOption.IGNORE_CASE
        )
        val match = wakeRegex.find(transcript)
        if (match != null) {
            return WakeParseResult(
                matched = true,
                command = match.groupValues.getOrNull(1)?.trim().orEmpty()
            )
        }

        val directJassiRegex = Regex(
            pattern = "^(?:jassi|जस्सी|जसी)[\\s,!.?:;]*(.*)$",
            option = RegexOption.IGNORE_CASE
        )
        val directMatch = directJassiRegex.find(transcript.trim())
        if (directMatch != null) {
            return WakeParseResult(
                matched = true,
                command = directMatch.groupValues.getOrNull(1)?.trim().orEmpty()
            )
        }

        return WakeParseResult(matched = false, command = "")
    }
}
