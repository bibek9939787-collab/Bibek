package com.jassi.ai.ui

import android.app.Application
import android.content.Intent
import androidx.lifecycle.AndroidViewModel
import com.jassi.ai.model.AssistantPhase
import com.jassi.ai.model.JassiLanguage
import com.jassi.ai.model.MicState
import com.jassi.ai.model.PersonalityStyle
import com.jassi.ai.model.WorkspaceTab
import com.jassi.ai.service.JassiServiceState
import com.jassi.ai.service.JassiUiSnapshot
import com.jassi.ai.service.JassiVoiceService
import kotlinx.coroutines.flow.StateFlow

class JassiViewModel(application: Application) : AndroidViewModel(application) {

    val uiState: StateFlow<JassiUiSnapshot> = JassiServiceState.snapshot

    fun startDirectListening() {
        val ctx = getApplication<Application>()
        JassiVoiceService.sendCommand(ctx, JassiVoiceService.ACTION_START_DIRECT)
    }

    fun toggleWakeMode() {
        val ctx = getApplication<Application>()
        val current = uiState.value
        if (current.wakeModeEnabled) {
            JassiVoiceService.sendCommand(ctx, JassiVoiceService.ACTION_STOP_LISTENING)
        } else {
            JassiVoiceService.sendCommand(ctx, JassiVoiceService.ACTION_START_WAKE_MODE)
        }
    }

    fun stopListeningImmediately() {
        val ctx = getApplication<Application>()
        JassiVoiceService.sendCommand(ctx, JassiVoiceService.ACTION_STOP_LISTENING)
    }

    fun togglePauseListening() {
        val ctx = getApplication<Application>()
        JassiVoiceService.sendCommand(ctx, JassiVoiceService.ACTION_TOGGLE_PAUSE)
    }

    fun confirmPendingVoiceAction() {
        val ctx = getApplication<Application>()
        JassiVoiceService.sendCommand(ctx, JassiVoiceService.ACTION_CONFIRM_PENDING)
    }

    fun cancelPendingVoiceAction() {
        val ctx = getApplication<Application>()
        JassiVoiceService.sendCommand(ctx, JassiVoiceService.ACTION_CANCEL_PENDING)
    }

    fun setActiveTab(tab: WorkspaceTab) {
        JassiServiceState.update { it.copy(activeTab = tab) }
    }

    fun toggleMute() {
        val ctx = getApplication<Application>()
        JassiVoiceService.sendCommand(ctx, JassiVoiceService.ACTION_TOGGLE_MUTE)
    }

    fun setVoiceSpeed(speed: Float) {
        val clamped = speed.coerceIn(0.7f, 1.4f)
        JassiServiceState.update { it.copy(voiceSpeed = clamped) }
        val ctx = getApplication<Application>()
        val intent = Intent(ctx, JassiVoiceService::class.java).apply {
            action = JassiVoiceService.ACTION_SET_VOICE_SETTINGS
            putExtra(JassiVoiceService.EXTRA_VOICE_SPEED, clamped)
            putExtra(JassiVoiceService.EXTRA_VOICE_VOLUME, uiState.value.voiceVolume)
        }
        ctx.startService(intent)
    }

    fun setVoiceVolume(volume: Float) {
        val clamped = volume.coerceIn(0f, 1f)
        JassiServiceState.update { it.copy(voiceVolume = clamped) }
        val ctx = getApplication<Application>()
        val intent = Intent(ctx, JassiVoiceService::class.java).apply {
            action = JassiVoiceService.ACTION_SET_VOICE_SETTINGS
            putExtra(JassiVoiceService.EXTRA_VOICE_SPEED, uiState.value.voiceSpeed)
            putExtra(JassiVoiceService.EXTRA_VOICE_VOLUME, clamped)
        }
        ctx.startService(intent)
    }

    fun sendTextQuery(query: String) {
        val clean = query.trim()
        if (clean.isEmpty() || uiState.value.isThinking) return
        val ctx = getApplication<Application>()
        val intent = Intent(ctx, JassiVoiceService::class.java).apply {
            action = JassiVoiceService.ACTION_SUBMIT_TEXT_QUERY
            putExtra(JassiVoiceService.EXTRA_QUERY_TEXT, clean)
        }
        ctx.startService(intent)
    }

    fun speakMessage(text: String, language: JassiLanguage) {
        val ctx = getApplication<Application>()
        val intent = Intent(ctx, JassiVoiceService::class.java).apply {
            action = JassiVoiceService.ACTION_SPEAK_TEXT
            putExtra(JassiVoiceService.EXTRA_SPEAK_TEXT, text)
            putExtra(JassiVoiceService.EXTRA_SPEAK_LANG_ORDINAL, language.ordinal)
        }
        ctx.startService(intent)
    }

    fun stopSpeaking() {
        val ctx = getApplication<Application>()
        JassiVoiceService.sendCommand(ctx, JassiVoiceService.ACTION_STOP_SPEAKING)
    }

    fun setLanguage(language: JassiLanguage) {
        JassiServiceState.update { it.copy(language = language) }
        val state = uiState.value
        val ctx = getApplication<Application>()
        when {
            state.handsFreeActive -> JassiVoiceService.sendCommand(ctx, JassiVoiceService.ACTION_START_DIRECT)
            state.wakeModeEnabled -> JassiVoiceService.sendCommand(ctx, JassiVoiceService.ACTION_START_WAKE_MODE)
        }
    }

    fun setPersonalityStyle(style: PersonalityStyle) {
        JassiServiceState.update { it.copy(personalityStyle = style) }
    }

    fun resetConversation() {
        val ctx = getApplication<Application>()
        JassiVoiceService.sendCommand(ctx, JassiVoiceService.ACTION_RESET_SESSION)
    }

    fun setPermissionDeniedError(message: String) {
        JassiServiceState.update {
            it.copy(
                micState = MicState.ERROR,
                handsFreeActive = false,
                wakeModeEnabled = false,
                errorBanner = message
            )
        }
    }

    fun dismissError() {
        JassiServiceState.update {
            it.copy(
                errorBanner = null,
                micState = if (it.micState == MicState.ERROR) MicState.OFF else it.micState
            )
        }
    }

    fun computePhase(snapshot: JassiUiSnapshot): AssistantPhase {
        return when {
            snapshot.isThinking -> AssistantPhase.THINKING
            snapshot.isSpeaking -> AssistantPhase.SPEAKING
            snapshot.micState == MicState.LISTENING ||
                snapshot.micState == MicState.REQUESTING_PERMISSION -> AssistantPhase.LISTENING
            snapshot.micState == MicState.WAKE_STANDBY -> AssistantPhase.WAKE_STANDBY
            else -> AssistantPhase.IDLE
        }
    }
}
