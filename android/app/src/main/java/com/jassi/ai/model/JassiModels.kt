package com.jassi.ai.model

import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.UUID

enum class JassiLanguage(
    val displayLabel: String,
    val speechLocaleTag: String
) {
    AUTO("Auto", "en-US"),
    ENGLISH("English", "en-IN"),
    HINDI("हिन्दी", "hi-IN"),
    NEPALI("नेपाली", "ne-NP")
}

enum class MicState {
    OFF,
    REQUESTING_PERMISSION,
    WAKE_STANDBY,
    LISTENING,
    ERROR
}

enum class AssistantPhase {
    IDLE,
    WAKE_STANDBY,
    LISTENING,
    THINKING,
    SPEAKING
}

enum class WorkspaceTab(val label: String) {
    CHAT("Chat"),
    OFFLINE("Offline AI"),
    PRIVACY("Privacy Lock"),
    SYNC("Sync"),
    DEVICE("Device & Apps"),
    IMAGE("Docs & OCR"),
    IMAGE_GEN("Image Gen"),
    CALCULATOR("Calculator"),
    WEB_SEARCH("Web Search"),
    NOTES("Notes"),
    REMINDERS("Reminders"),
    SETTINGS("Settings"),
    MORE("About")
}

enum class PersonalityStyle(val label: String, val subtitle: String) {
    FRIENDLY("Warm & Friendly", "Upbeat conversational helper"),
    TUTOR("Study Tutor", "Step-by-step clear teacher"),
    CONCISE("Concise & Fast", "Direct short replies"),
    FORMAL("Calm & Formal", "Polished respectful tone")
}

data class ChatMessage(
    val id: String = UUID.randomUUID().toString(),
    val isFromUser: Boolean,
    val text: String,
    val timestamp: String = currentFormattedTime(),
    val detectedLanguage: JassiLanguage = JassiLanguage.ENGLISH,
    val isError: Boolean = false
)

data class NoteItem(
    val id: String = UUID.randomUUID().toString(),
    val title: String,
    val content: String,
    val updatedAt: String = currentFormattedTime(),
    val category: String = "General",
    val pinned: Boolean = false
)

data class ReminderItem(
    val id: String = UUID.randomUUID().toString(),
    val title: String,
    val dueTime: String,
    val completed: Boolean = false,
    val dailyStudy: Boolean = false,
    val notifyEnabled: Boolean = true
)

object JassiConstants {
    const val CREATOR_NAME = "Bibek Mahato"
    const val CREATOR_CREDIT = "Created by Bibek Mahato"

    fun initialGreetingMessage(): ChatMessage {
        return ChatMessage(
            id = "jassi-greeting",
            isFromUser = false,
            text = "Hello Boss! I am JASSI AI. Tap START VOICE CHAT for continuous female voice conversation in English, हिन्दी, or नेपाली.",
            detectedLanguage = JassiLanguage.ENGLISH
        )
    }
}

fun currentFormattedTime(): String {
    return SimpleDateFormat("hh:mm a", Locale.getDefault()).format(Date())
}
