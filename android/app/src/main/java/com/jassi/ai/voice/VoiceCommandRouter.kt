package com.jassi.ai.voice

import com.jassi.ai.model.JassiLanguage
import com.jassi.ai.model.PersonalityStyle
import java.util.Locale

sealed interface VoiceAction {
    data object VoiceListen : VoiceAction
    data object VoiceStop : VoiceAction
    data object VoicePause : VoiceAction
    data object VoiceMute : VoiceAction
    data object VoiceResume : VoiceAction
    data class VoiceSpeed(val faster: Boolean) : VoiceAction

    data class InternetSearch(val query: String?) : VoiceAction
    data class InternetWeather(val city: String) : VoiceAction
    data class InternetNews(val sports: Boolean) : VoiceAction
    data class InternetTime(val zoneLabel: String, val timeZoneId: String) : VoiceAction

    data class DeviceOpenApp(val appName: String) : VoiceAction
    data class DeviceOpenSetting(val settingKey: String, val label: String) : VoiceAction
    data class DeviceSetAlarm(val hour: Int, val minute: Int, val label: String) : VoiceAction

    data class ReminderCreate(
        val title: String,
        val dueTime: String,
        val dailyStudy: Boolean
    ) : VoiceAction
    data object ReminderShow : VoiceAction
    data object ReminderDeleteCompleted : VoiceAction

    data class PersonalitySetLanguage(val language: JassiLanguage) : VoiceAction
    data object PersonalityRememberLanguage : VoiceAction
    data object PersonalityChangeVoice : VoiceAction
    data class PersonalitySetStyle(val style: PersonalityStyle) : VoiceAction

    data class OfflineToggle(val enabled: Boolean) : VoiceAction
    data class OfflineCalculate(val expression: String) : VoiceAction
    data object OfflineOpenNotes : VoiceAction
    data object OfflineCheckConnection : VoiceAction

    data class DocAnalyze(val task: String) : VoiceAction

    data object CodingOpen : VoiceAction
    data class CodingGenerate(val prompt: String, val languageHint: String) : VoiceAction
    data object CodingFindErrors : VoiceAction
    data class CodingExplain(val languageHint: String) : VoiceAction

    data object ImageGenOpen : VoiceAction
    data class ImageGenCreate(val prompt: String) : VoiceAction
    data object ImageGenSave : VoiceAction

    data class Clarify(val prompt: String) : VoiceAction
    data class ChatFallback(val query: String) : VoiceAction
}

data class RoutedVoiceCommand(
    val matched: Boolean,
    val feature: Int?,
    val action: VoiceAction,
    val rawTranscript: String,
    val normalizedTranscript: String,
    val requiresConfirmation: Boolean = false,
    val confirmationPrompt: String? = null,
    val statusLabel: String
)

object VoiceCommandRouter {

    private val WAKE_PREFIX = Regex(
        "^(?:hey|hi|ok|okay|hello|हे|ओके)?\\s*(?:jassi|jessie|jacy|jasi|jassy|jc|chassi|जस्सी|जसी)[\\s,!.?:;]*(.*)$",
        RegexOption.IGNORE_CASE
    )

    fun stripWakePrefix(text: String): String {
        val cleaned = text.trim()
        val match = WAKE_PREFIX.matchEntire(cleaned)
        if (match != null) {
            val rest = match.groupValues[1].trim()
            if (rest.isNotEmpty()) return rest
        }
        return cleaned
    }

    fun parseConfirmationReply(transcript: String): Boolean? {
        val lower = stripWakePrefix(transcript).lowercase(Locale.ROOT).trim()
        if (lower.isEmpty()) return null
        if (Regex("^(?:yes|yeah|yep|sure|ok|okay|confirm|do it|save it|open it|proceed|go ahead)(?:[\\s.!?,;]|$)")
                .containsMatchIn(lower) ||
            Regex("^(?:हाँ|हां|जी|ठीक है|करो|खोलो|हो|गर्नुहोस्|पक्का)(?:[\\s.!?,;।]|$)")
                .containsMatchIn(lower)
        ) {
            return true
        }
        if (Regex("^(?:no|nope|cancel|dont|don't|stop|never mind|abort)(?:[\\s.!?,;]|$)")
                .containsMatchIn(lower) ||
            Regex("^(?:नहीं|न|मत करो|रद्द करो|होइन|बन्द)(?:[\\s.!?,;।]|$)")
                .containsMatchIn(lower)
        ) {
            return false
        }
        return null
    }

    private fun parseSpokenTime(text: String): Triple<String?, Int?, Int?> {
        val match = Regex("\\b(\\d{1,2})(?::(\\d{2}))?\\s*(a\\.?m\\.?|p\\.?m\\.?|baje|बजे)?\\b", RegexOption.IGNORE_CASE)
            .find(text) ?: return Triple(null, null, null)
        var hour = match.groupValues[1].toIntOrNull() ?: return Triple(null, null, null)
        val minute = match.groupValues[2].toIntOrNull() ?: 0
        val meridiem = match.groupValues[3].lowercase(Locale.ROOT).replace(".", "")
        if (minute > 59 || hour > 24) return Triple(null, null, null)

        val isMorning = meridiem == "am" || Regex("(morning|subah|सुबह|बिहान)", RegexOption.IGNORE_CASE).containsMatchIn(text)
        val isEvening = meridiem == "pm" || Regex("(evening|night|shaam|sham|raat|शाम|रात|बेलुका)", RegexOption.IGNORE_CASE).containsMatchIn(text)

        if (isEvening && hour < 12) hour += 12
        else if (isMorning && hour == 12) hour = 0
        else if (meridiem.isEmpty() && !isMorning && !isEvening && (hour == 6 || hour == 7)) hour += 12

        val formatted = String.format(Locale.US, "%02d:%02d", hour, minute)
        return Triple(formatted, hour, minute)
    }

    private fun extractAppName(cmd: String): String? {
        val m = Regex("(?:open|launch|start|kholo|chalao|खोलो|चलाओ|खोल्नुहोस्)\\s+(.+)", RegexOption.IGNORE_CASE)
            .find(cmd) ?: return null
        val candidate = m.groupValues[1]
            .replace(Regex("\\b(?:app|application|please|kholo|karo|ऐप)\\b", RegexOption.IGNORE_CASE), "")
            .replace(Regex("[.!?]+$"), "")
            .trim()
        if (candidate.isEmpty()) return null
        return when {
            candidate.contains("youtube", ignoreCase = true) || candidate.contains("यूट्यूब") -> "YouTube"
            candidate.contains("whatsapp", ignoreCase = true) || candidate.contains("व्हाट्सएप") -> "WhatsApp"
            candidate.contains("chrome", ignoreCase = true) || candidate.contains("क्रोम") -> "Chrome"
            candidate.contains("spotify", ignoreCase = true) -> "Spotify"
            candidate.contains("maps", ignoreCase = true) -> "Maps"
            candidate.contains("gmail", ignoreCase = true) -> "Gmail"
            candidate.contains("instagram", ignoreCase = true) -> "Instagram"
            candidate.contains("calculator", ignoreCase = true) -> "Calculator"
            candidate.contains("clock", ignoreCase = true) -> "Clock"
            else -> candidate
        }
    }

    private fun detectCodeLanguage(text: String): String = when {
        Regex("\\bpython\\b|पायथन", RegexOption.IGNORE_CASE).containsMatchIn(text) -> "Python"
        Regex("\\bkotlin\\b|कोटलिन", RegexOption.IGNORE_CASE).containsMatchIn(text) -> "Kotlin"
        Regex("\\bjavascript\\b|\\bjs\\b", RegexOption.IGNORE_CASE).containsMatchIn(text) -> "JavaScript"
        Regex("\\breact\\b", RegexOption.IGNORE_CASE).containsMatchIn(text) -> "React"
        Regex("\\bjava\\b(?!script)", RegexOption.IGNORE_CASE).containsMatchIn(text) -> "Java"
        Regex("\\bsql\\b", RegexOption.IGNORE_CASE).containsMatchIn(text) -> "SQL"
        else -> "HTML"
    }

    fun route(rawTranscript: String): RoutedVoiceCommand {
        val raw = rawTranscript.trim()
        val cmd = stripWakePrefix(raw)
        val lower = cmd.lowercase(Locale.ROOT)
        val origLower = raw.lowercase(Locale.ROOT)

        // Feature 1: Wake listen cue / Stop / Pause / Mute / Resume / Speed
        if (Regex("^(?:listen to me|listen|meri baat suno|suno|मेरी बात सुनो|सुनो|मेरो कुरा सुन)[.!?,;।\\s]*$", RegexOption.IGNORE_CASE)
                .matches(cmd) ||
            Regex("^(?:hey|hi|ok|hello|हे)?\\s*(?:jassi|jessie|जस्सी)[,!.\\s]*$", RegexOption.IGNORE_CASE)
                .matches(raw)
        ) {
            return RoutedVoiceCommand(true, 1, VoiceAction.VoiceListen, raw, cmd, statusLabel = "Voice Assistant · Listening")
        }

        if (Regex("(?:stop\\s+voice(?:\\s+chat)?|stop\\s+listening|band\\s+ho\\s+jao|voice\\s+chat\\s+band|goodbye\\s+jassi|वॉइस\\s*(?:चैट)?\\s*बंद|बंद\\s*हो\\s*जाओ|बन्द\\s*गर्नुहोस्)")
                .containsMatchIn(origLower)
        ) {
            return RoutedVoiceCommand(true, 1, VoiceAction.VoiceStop, raw, cmd, statusLabel = "Voice Assistant · Stopping")
        }

        if (Regex("\\b(?:pause\\s+(?:voice|listening)|pause)\\b").containsMatchIn(lower)) {
            return RoutedVoiceCommand(true, 1, VoiceAction.VoicePause, raw, cmd, statusLabel = "Voice Assistant · Paused")
        }
        if (Regex("\\b(?:mute|chup|silent|चुप|म्यूट)\\b").containsMatchIn(lower)) {
            return RoutedVoiceCommand(true, 1, VoiceAction.VoiceMute, raw, cmd, statusLabel = "Voice Assistant · Muted")
        }
        if (Regex("\\b(?:unmute|resume\\s+(?:voice|speaker|listening))\\b").containsMatchIn(lower)) {
            return RoutedVoiceCommand(true, 1, VoiceAction.VoiceResume, raw, cmd, statusLabel = "Voice Assistant · Resumed")
        }
        if (Regex("(?:speak\\s+slower|slow\\s+down|dheere\\s+bolo|धीरे\\s*बोलो|बिस्तारै\\s*बोल)").containsMatchIn(lower)) {
            return RoutedVoiceCommand(true, 1, VoiceAction.VoiceSpeed(faster = false), raw, cmd, statusLabel = "Voice Assistant · Slower")
        }
        if (Regex("(?:speak\\s+faster|speed\\s+up|tez\\s+bolo|तेज़\\s*बोलो|छिटो\\s*बोल)").containsMatchIn(lower)) {
            return RoutedVoiceCommand(true, 1, VoiceAction.VoiceSpeed(faster = true), raw, cmd, statusLabel = "Voice Assistant · Faster")
        }

        // Feature 9: AI Image Generator
        if (Regex("(?:open\\s+(?:the\\s+)?(?:ai\\s+)?image\\s+generator|image\\s+generator\\s+(?:kholo|open)|इमेज\\s*जनरेटर\\s*खोलो)").containsMatchIn(lower)) {
            return RoutedVoiceCommand(true, 9, VoiceAction.ImageGenOpen, raw, cmd, statusLabel = "Image Generator · Opening")
        }
        if (Regex("(?:save\\s+(?:this|the)?\\s*(?:generated\\s+)?(?:image|picture|photo)|image\\s+save\\s+karo)").containsMatchIn(lower)) {
            return RoutedVoiceCommand(true, 9, VoiceAction.ImageGenSave, raw, cmd, statusLabel = "Image Generator · Save")
        }
        if (Regex("(?:create|generate|draw|make|banao|बनाओ)\\s+(?:an?\\s+|beautiful\\s+)?.*?\\b(?:image|picture|photo|wallpaper|illustration|तस्वीर|फोटो|चित्र)\\b").containsMatchIn(lower)) {
            val prompt = cmd.replace(Regex("^(?:please\\s+)?(?:create|generate|draw|make|banao|बनाओ)\\s+(?:me\\s+)?", RegexOption.IGNORE_CASE), "")
                .replace(Regex("[.!?,;]+$"), "")
                .trim()
            return if (prompt.isEmpty() || Regex("^(?:an?\\s+)?(?:image|picture|photo)$", RegexOption.IGNORE_CASE).matches(prompt)) {
                RoutedVoiceCommand(true, 9, VoiceAction.Clarify("What image would you like me to generate, Boss?"), raw, cmd, statusLabel = "Image Generator · Waiting for Prompt")
            } else {
                RoutedVoiceCommand(true, 9, VoiceAction.ImageGenCreate(prompt), raw, cmd, statusLabel = "Image Generator · Creating")
            }
        }

        // Feature 8: Coding Assistant
        if (Regex("(?:open\\s+(?:the\\s+)?coding\\s+(?:assistant|studio)|coding\\s+(?:assistant|studio)\\s+(?:kholo|open)|कोडिंग\\s*(?:असिस्टेंट|स्टूडियो)\\s*खोलो)").containsMatchIn(lower)) {
            return RoutedVoiceCommand(true, 8, VoiceAction.CodingOpen, raw, cmd, statusLabel = "Coding Assistant · Opening")
        }
        if (Regex("(?:find\\s+(?:bugs|errors|error)|debug\\s+(?:my\\s+)?code|code\\s+(?:mein|me)\\s+error)").containsMatchIn(lower)) {
            return RoutedVoiceCommand(true, 8, VoiceAction.CodingFindErrors, raw, cmd, statusLabel = "Coding Assistant · Debugging")
        }
        if (Regex("(?:explain\\s+(?:this\\s+|the\\s+)?(?:javascript|js|python|kotlin|html|css|java|sql|code)|code\\s+samjhao)").containsMatchIn(lower)) {
            return RoutedVoiceCommand(true, 8, VoiceAction.CodingExplain(detectCodeLanguage(cmd)), raw, cmd, statusLabel = "Coding Assistant · Explaining")
        }
        if (Regex("(?:create|build|write|generate|likho|बनाओ)\\s+.*?\\b(?:html\\s+website|website|python\\s+code|kotlin\\s+code|javascript\\s+code|java\\s+code|sql\\s+query|program|script)\\b").containsMatchIn(lower)) {
            val lang = detectCodeLanguage(cmd)
            return RoutedVoiceCommand(true, 8, VoiceAction.CodingGenerate(cmd, lang), raw, cmd, statusLabel = "Coding Assistant · $lang")
        }

        // Feature 7: Document & Image Analysis
        if (Regex("(?:analyze\\s+(?:this|the|my)\\s+(?:image|photo|picture)|read\\s+(?:this|the|my)\\s+pdf|explain\\s+(?:this|the)\\s+diagram|summarize\\s+(?:my\\s+|this\\s+|the\\s+)?(?:uploaded\\s+)?document|ocr\\s+(?:this|image)|pdf\\s+(?:padho|read))").containsMatchIn(lower)) {
            val task = when {
                lower.contains("diagram") -> "diagram"
                lower.contains("summarize") -> "summarize"
                lower.contains("pdf") || lower.contains("ocr") || lower.contains("read") -> "ocr"
                else -> "custom"
            }
            return RoutedVoiceCommand(true, 7, VoiceAction.DocAnalyze(task), raw, cmd, statusLabel = "Document & OCR · Ready")
        }

        // Feature 6: Offline AI
        if (Regex("(?:switch\\s+to\\s+offline\\s+mode|go\\s+offline|enable\\s+offline|offline\\s+mode\\s+(?:on|karo))").containsMatchIn(lower)) {
            return RoutedVoiceCommand(true, 6, VoiceAction.OfflineToggle(true), raw, cmd, statusLabel = "Offline AI · Enabled")
        }
        if (Regex("(?:switch\\s+to\\s+online\\s+mode|go\\s+online|disable\\s+offline)").containsMatchIn(lower)) {
            return RoutedVoiceCommand(true, 6, VoiceAction.OfflineToggle(false), raw, cmd, statusLabel = "Offline AI · Online")
        }
        if (Regex("(?:calculate|compute|plus|minus|times|divided\\s+by|kitna\\s+hota)").containsMatchIn(lower) &&
            Regex("\\d").containsMatchIn(lower)
        ) {
            val expr = cmd
                .replace(Regex("\\b(?:calculate|compute|karo|batao|what\\s+is|equals?)\\b", RegexOption.IGNORE_CASE), "")
                .replace("plus", "+", ignoreCase = true)
                .replace("minus", "-", ignoreCase = true)
                .replace("times", "*", ignoreCase = true)
                .replace("multiplied by", "*", ignoreCase = true)
                .replace("divided by", "/", ignoreCase = true)
                .replace(Regex("[.!?]+$"), "")
                .trim()
            return RoutedVoiceCommand(true, 6, VoiceAction.OfflineCalculate(expr.ifEmpty { cmd }), raw, cmd, statusLabel = "Offline AI · Calculating")
        }
        if (Regex("(?:open\\s+(?:my\\s+)?(?:saved\\s+)?notes|show\\s+(?:my\\s+)?notes|notes\\s+kholo)").containsMatchIn(lower)) {
            return RoutedVoiceCommand(true, 6, VoiceAction.OfflineOpenNotes, raw, cmd, statusLabel = "Offline AI · Notes")
        }
        if (Regex("(?:check\\s+(?:my\\s+)?internet(?:\\s+connection)?|am\\s+i\\s+online|internet\\s+status)").containsMatchIn(lower)) {
            return RoutedVoiceCommand(true, 6, VoiceAction.OfflineCheckConnection, raw, cmd, statusLabel = "Offline AI · Network Check")
        }

        // Feature 5: Personal AI Personality
        if (Regex("(?:remember\\s+my\\s+language|save\\s+my\\s+language)").containsMatchIn(lower)) {
            return RoutedVoiceCommand(true, 5, VoiceAction.PersonalityRememberLanguage, raw, cmd, statusLabel = "AI Personality · Remember Language")
        }
        if (Regex("(?:speak\\s+(?:in\\s+)?hindi|hindi\\s+(?:mein|me)\\s+(?:baat|bolo)|reply\\s+in\\s+hindi|हिंदी\\s*(?:में|मे)\\s*(?:बोलो|बात))").containsMatchIn(lower)) {
            return RoutedVoiceCommand(true, 5, VoiceAction.PersonalitySetLanguage(JassiLanguage.HINDI), raw, cmd, statusLabel = "AI Personality · Hindi")
        }
        if (Regex("(?:speak\\s+(?:in\\s+)?nepali|nepali\\s+(?:mein|ma|me)\\s+(?:baat|bolo|bol)|reply\\s+in\\s+nepali|नेपाली\\s*(?:मा|में)\\s*बोल)").containsMatchIn(lower)) {
            return RoutedVoiceCommand(true, 5, VoiceAction.PersonalitySetLanguage(JassiLanguage.NEPALI), raw, cmd, statusLabel = "AI Personality · Nepali")
        }
        if (Regex("(?:speak\\s+(?:in\\s+)?english|english\\s+(?:mein|me)\\s+(?:baat|bolo)|reply\\s+in\\s+english)").containsMatchIn(lower)) {
            return RoutedVoiceCommand(true, 5, VoiceAction.PersonalitySetLanguage(JassiLanguage.ENGLISH), raw, cmd, statusLabel = "AI Personality · English")
        }
        if (Regex("(?:change\\s+(?:your\\s+)?voice|switch\\s+voice)").containsMatchIn(lower)) {
            return RoutedVoiceCommand(true, 5, VoiceAction.PersonalityChangeVoice, raw, cmd, statusLabel = "AI Personality · Voice Tone")
        }
        if (Regex("(?:friendly\\s+(?:speaking\\s+)?style|be\\s+friendly|tutor\\s+style|concise\\s+style|formal\\s+style)").containsMatchIn(lower)) {
            val style = when {
                lower.contains("tutor") -> PersonalityStyle.TUTOR
                lower.contains("concise") -> PersonalityStyle.CONCISE
                lower.contains("formal") -> PersonalityStyle.FORMAL
                else -> PersonalityStyle.FRIENDLY
            }
            return RoutedVoiceCommand(true, 5, VoiceAction.PersonalitySetStyle(style), raw, cmd, statusLabel = "AI Personality · ${style.label}")
        }

        // Feature 4: Smart Reminders
        if (Regex("(?:show|open|list|read)\\s+(?:my\\s+|all\\s+)?reminders?").containsMatchIn(lower)) {
            return RoutedVoiceCommand(true, 4, VoiceAction.ReminderShow, raw, cmd, statusLabel = "Smart Reminders · Showing")
        }
        if (Regex("(?:delete|clear|remove)\\s+(?:my\\s+|all\\s+)?completed\\s+reminders?").containsMatchIn(lower)) {
            return RoutedVoiceCommand(
                true, 4, VoiceAction.ReminderDeleteCompleted, raw, cmd,
                requiresConfirmation = true,
                confirmationPrompt = "Confirm deleting your completed reminders? Say Yes or No.",
                statusLabel = "Smart Reminders · Confirm Delete"
            )
        }
        if (Regex("(?:remind\\s+me|set\\s+(?:a\\s+)?reminder|reminder\\s+(?:dena|laga|rakh|set)|याद\\s*दिलाना)").containsMatchIn(lower)) {
            val isTomorrow = Regex("\\b(?:tomorrow|kal|कल|भोलि)\\b", RegexOption.IGNORE_CASE).containsMatchIn(cmd)
            val (formattedTime, _, _) = parseSpokenTime(cmd)
            var title = cmd
                .replace(Regex("\\b(?:hey|jassi|please|tomorrow|today|kal|aaj|mujhe|ka|ke|ki)\\b", RegexOption.IGNORE_CASE), " ")
                .replace(Regex("\\b(?:remind me(?: to| about)?|set (?:a )?reminder(?: for| to| about)?|reminder dena|reminder)\\b", RegexOption.IGNORE_CASE), " ")
                .replace(Regex("\\b(?:at|on|by)\\s+\\d{1,2}(?::\\d{2})?\\s*(?:a\\.?m\\.?|p\\.?m\\.?)?\\b", RegexOption.IGNORE_CASE), " ")
                .replace(Regex("[.!?,;]+"), " ")
                .replace(Regex("\\s+"), " ")
                .trim()
            if (Regex("padhai|study|पढ़ाई", RegexOption.IGNORE_CASE).containsMatchIn(cmd) && title.length < 3) {
                title = "Study Session"
            } else if (title.contains("padhai", ignoreCase = true)) {
                title = "Study (Padhai)"
            } else if (title.isEmpty() && cmd.contains("homework", ignoreCase = true)) {
                title = "Homework"
            }
            if (title.isEmpty()) {
                return RoutedVoiceCommand(true, 4, VoiceAction.Clarify("What should I remind you about, Boss?"), raw, cmd, statusLabel = "Smart Reminders · Clarification")
            }
            val due = when {
                formattedTime != null && isTomorrow -> "Tomorrow $formattedTime"
                formattedTime != null -> formattedTime
                isTomorrow -> "Tomorrow 09:00"
                else -> "Today"
            }
            val dailyStudy = Regex("(?:study|padhai|homework|revision|exam)", RegexOption.IGNORE_CASE).containsMatchIn(cmd)
            val cleanTitle = title.replaceFirstChar { it.uppercase() }
            return RoutedVoiceCommand(
                true, 4, VoiceAction.ReminderCreate(cleanTitle, due, dailyStudy), raw, cmd,
                requiresConfirmation = true,
                confirmationPrompt = "I prepared reminder \"$cleanTitle\" for $due. Save it to Calendar? Say Yes or No.",
                statusLabel = "Smart Reminders · Confirm Save"
            )
        }

        // Feature 3: Android Phone Control (Confirmation mandatory!)
        if (Regex("(?:set\\s+(?:an\\s+)?alarm|alarm\\s+(?:laga|set)|अलार्म\\s*लगाओ)").containsMatchIn(lower)) {
            val (_, h, m) = parseSpokenTime(cmd)
            val safeH = h ?: 7
            val safeM = m ?: 0
            val disp = String.format(Locale.US, "%02d:%02d", safeH, safeM)
            return RoutedVoiceCommand(
                true, 3, VoiceAction.DeviceSetAlarm(safeH, safeM, "JASSI Voice Alarm"), raw, cmd,
                requiresConfirmation = true,
                confirmationPrompt = "Confirm setting an alarm for $disp in the Clock app? Say Yes or No.",
                statusLabel = "Phone Control · Confirm Alarm ($disp)"
            )
        }
        if (Regex("(?:wi-?fi\\s*settings|turn\\s+on\\s+wi-?fi|wifi\\s+kholo|bluetooth\\s*settings|open\\s+(?:device\\s+)?settings|open\\s+camera|camera\\s+kholo)").containsMatchIn(lower)) {
            val (key, label) = when {
                lower.contains("wifi") || lower.contains("wi-fi") -> "wifi" to "Wi-Fi Settings"
                lower.contains("bluetooth") -> "bluetooth" to "Bluetooth Settings"
                lower.contains("camera") -> "camera" to "Camera"
                else -> "settings" to "Android Settings"
            }
            return RoutedVoiceCommand(
                true, 3, VoiceAction.DeviceOpenSetting(key, label), raw, cmd,
                requiresConfirmation = true,
                confirmationPrompt = "Confirm opening $label? Say Yes or No.",
                statusLabel = "Phone Control · Confirm $label"
            )
        }
        if (Regex("^(?:open|launch|kholo|खोलो)\\b").containsMatchIn(lower) && !lower.contains("website")) {
            val appName = extractAppName(cmd)
                ?: return RoutedVoiceCommand(true, 3, VoiceAction.Clarify("Which app should I open, Boss?"), raw, cmd, statusLabel = "Phone Control · Clarification")
            return RoutedVoiceCommand(
                true, 3, VoiceAction.DeviceOpenApp(appName), raw, cmd,
                requiresConfirmation = true,
                confirmationPrompt = "Confirm opening $appName? Say Yes or No.",
                statusLabel = "Phone Control · Confirm $appName"
            )
        }

        // Feature 2: Real-Time Internet
        if (Regex("(?:weather|mausam|मौसम|तापमान|temperature)").containsMatchIn(lower)) {
            val afterPrep = Regex("(?:in|of|at|for)\\s+([a-zA-Z\\u0900-\\u097F\\s]{2,28})", RegexOption.IGNORE_CASE).find(cmd)?.groupValues?.get(1)
            val beforeKa = Regex("([a-zA-Z\\u0900-\\u097F]{2,24})\\s+(?:ka|ko|ki)\\s+(?:aaj\\s+ka\\s+)?(?:weather|mausam)", RegexOption.IGNORE_CASE).find(cmd)?.groupValues?.get(1)
            val city = (afterPrep ?: beforeKa ?: "")
                .replace(Regex("\\b(?:today|aaj|current|live|batao|kaisa)\\b", RegexOption.IGNORE_CASE), "")
                .replace(Regex("[.!?,;]+"), "")
                .trim()
                .ifEmpty { if (lower.contains("nepal") || lower.contains("kathmandu")) "Kathmandu" else "New Delhi" }
            return RoutedVoiceCommand(true, 2, VoiceAction.InternetWeather(city), raw, cmd, statusLabel = "Internet · Weather ($city)")
        }
        if (Regex("(?:latest\\s+news|news\\s+sunao|breaking\\s+news|live\\s+sports|cricket\\s+score)").containsMatchIn(lower)) {
            val isSports = Regex("(?:sports|cricket|football|score|ipl)").containsMatchIn(lower)
            return RoutedVoiceCommand(true, 2, VoiceAction.InternetNews(isSports), raw, cmd, statusLabel = if (isSports) "Internet · Sports" else "Internet · News")
        }
        if (Regex("(?:current\\s+time|time\\s+batao|samay\\s+batao|kati\\s+bajyo)").containsMatchIn(lower)) {
            val (label, tz) = when {
                lower.contains("nepal") || lower.contains("kathmandu") -> "Nepal (Kathmandu)" to "Asia/Kathmandu"
                lower.contains("india") || lower.contains("delhi") -> "India (New Delhi)" to "Asia/Kolkata"
                else -> "Local Time" to java.util.TimeZone.getDefault().id
            }
            return RoutedVoiceCommand(true, 2, VoiceAction.InternetTime(label, tz), raw, cmd, statusLabel = "Internet · $label")
        }
        if (Regex("(?:search\\s+(?:the\\s+)?internet|search\\s+.*?\\bonline|search\\s+on\\s+google)").containsMatchIn(lower)) {
            val q = cmd.replace(Regex("\\b(?:search(?:\\s+the)?\\s+internet(?:\\s+for)?|search(?:\\s+this\\s+topic)?\\s+online|search\\s+on\\s+google)\\b", RegexOption.IGNORE_CASE), "")
                .replace(Regex("[.!?]+$"), "")
                .trim()
            return RoutedVoiceCommand(true, 2, VoiceAction.InternetSearch(q.ifEmpty { null }), raw, cmd, statusLabel = "Internet · Search")
        }

        return RoutedVoiceCommand(false, null, VoiceAction.ChatFallback(cmd.ifEmpty { raw }), raw, cmd, statusLabel = "Voice AI · Asking Gemini")
    }
}
