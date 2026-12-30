package com.jassi.ai.service

import com.jassi.ai.model.ChatMessage
import com.jassi.ai.model.JassiConstants
import com.jassi.ai.model.JassiLanguage
import com.jassi.ai.model.MicState
import com.jassi.ai.model.PersonalityStyle
import com.jassi.ai.model.WorkspaceTab
import com.jassi.ai.voice.VoiceAction
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

data class PendingVoiceConfirmation(
    val label: String,
    val prompt: String,
    val action: VoiceAction
)

data class JassiUiSnapshot(
    val messages: List<ChatMessage> = listOf(JassiConstants.initialGreetingMessage()),
    val micState: MicState = MicState.OFF,
    val handsFreeActive: Boolean = false,
    val wakeModeEnabled: Boolean = false,
    val isPaused: Boolean = false,
    val isMuted: Boolean = false,
    val offlineModeEnabled: Boolean = false,
    val voiceSpeed: Float = 0.98f,
    val voiceVolume: Float = 1.0f,
    val isThinking: Boolean = false,
    val isSpeaking: Boolean = false,
    val language: JassiLanguage = JassiLanguage.AUTO,
    val personalityStyle: PersonalityStyle = PersonalityStyle.FRIENDLY,
    val activeTab: WorkspaceTab = WorkspaceTab.CHAT,
    val audioLevel: Float = 0f,
    val interimTranscript: String = "",
    val lastRecognizedSpeech: String = "",
    val currentActionStatus: String = "Ready · Say \"Hey Jassi\" or tap START VOICE CHAT",
    val pendingConfirmation: PendingVoiceConfirmation? = null,
    val errorBanner: String? = null
)

object JassiServiceState {
    private val _snapshot = MutableStateFlow(JassiUiSnapshot())
    val snapshot: StateFlow<JassiUiSnapshot> = _snapshot.asStateFlow()

    fun update(transform: (JassiUiSnapshot) -> JassiUiSnapshot) {
        _snapshot.update(transform)
    }

    fun appendMessage(message: ChatMessage) {
        _snapshot.update { current ->
            current.copy(messages = current.messages + message)
        }
    }

    fun clearConversation() {
        _snapshot.update { current ->
            current.copy(
                messages = listOf(JassiConstants.initialGreetingMessage()),
                errorBanner = null
            )
        }
    }
}
