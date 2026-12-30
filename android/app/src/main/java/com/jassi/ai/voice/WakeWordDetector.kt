package com.jassi.ai.voice

import com.jassi.ai.model.JassiLanguage

/**
 * Contract for on-device wake-word and speech capture implementations.
 * Implementations must never record or upload raw background audio silently.
 */
interface WakeWordDetector {
    val wakePhrase: String

    fun startWakeStandby(
        language: JassiLanguage,
        onWakeDetected: (inlineCommand: String?) -> Unit,
        onInterimTranscript: (String) -> Unit,
        onAudioLevelChanged: (Float) -> Unit,
        onError: (String, Boolean) -> Unit
    )

    fun startDirectCapture(
        language: JassiLanguage,
        onFinalTranscript: (String) -> Unit,
        onInterimTranscript: (String) -> Unit,
        onAudioLevelChanged: (Float) -> Unit,
        onError: (String, Boolean) -> Unit
    )

    fun stopImmediately()
}
