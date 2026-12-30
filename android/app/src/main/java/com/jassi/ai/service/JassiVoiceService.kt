package com.jassi.ai.service

import android.Manifest
import android.app.Notification
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import android.provider.MediaStore
import android.provider.Settings
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import com.jassi.ai.MainActivity
import com.jassi.ai.ai.GeminiResult
import com.jassi.ai.ai.JassiGeminiRepository
import com.jassi.ai.ai.OfflineAssistantEngine
import com.jassi.ai.device.DeviceActionResult
import com.jassi.ai.device.DeviceIntegrationManager
import com.jassi.ai.model.ChatMessage
import com.jassi.ai.model.JassiLanguage
import com.jassi.ai.model.MicState
import com.jassi.ai.model.PersonalityStyle
import com.jassi.ai.model.WorkspaceTab
import com.jassi.ai.voice.JassiTextToSpeech
import com.jassi.ai.voice.OnDeviceWakeWordDetector
import com.jassi.ai.voice.VoiceAction
import com.jassi.ai.voice.VoiceCommandRouter
import com.jassi.ai.voice.WakeWordDetector
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/**
 * Foreground microphone service enabling continuous hands-free voice conversation
 * and "Hey Jassi" wake mode even when the screen is locked.
 * Stops microphone access immediately when disabled.
 */
class JassiVoiceService : Service() {

    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private lateinit var wakeDetector: WakeWordDetector
    private lateinit var geminiRepository: JassiGeminiRepository
    private lateinit var ttsManager: JassiTextToSpeech
    private var wakeLock: PowerManager.WakeLock? = null
    private var activeQueryJob: Job? = null
    private var lastSpokenText: String = ""
    private var lastSpokenEndedAtMs: Long = 0L
    private var lastSubmittedQuery: String = ""
    private var lastSubmittedAtMs: Long = 0L
    private var networkRetryCount: Int = 0

    override fun onCreate() {
        super.onCreate()
        wakeDetector = OnDeviceWakeWordDetector(applicationContext)
        geminiRepository = JassiGeminiRepository(applicationContext)
        ttsManager = JassiTextToSpeech(applicationContext) { speaking ->
            JassiServiceState.update { it.copy(isSpeaking = speaking) }
            updateNotificationIfRunning()
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_START_DIRECT -> {
                if (!hasMicPermission()) {
                    reportPermissionMissing()
                    return START_NOT_STICKY
                }
                promoteToForeground(
                    title = "JASSI AI · Hands-Free Listening",
                    text = "Listening for your voice, Boss..."
                )
                acquireWakeLock()
                JassiServiceState.update {
                    it.copy(handsFreeActive = true, wakeModeEnabled = false)
                }
                startDirectListening()
            }

            ACTION_START_WAKE_MODE -> {
                if (!hasMicPermission()) {
                    reportPermissionMissing()
                    return START_NOT_STICKY
                }
                promoteToForeground(
                    title = "JASSI AI · Wake Standby",
                    text = "Say \"Hey Jassi\" anytime (even with screen locked)"
                )
                acquireWakeLock()
                JassiServiceState.update {
                    it.copy(handsFreeActive = false, wakeModeEnabled = true)
                }
                startWakeStandby()
            }

            ACTION_STOP_LISTENING -> {
                stopListeningAndShutdownService()
            }

            ACTION_STOP_SPEAKING -> {
                ttsManager.stop()
                updateNotificationIfRunning()
            }

            ACTION_TOGGLE_PAUSE -> {
                togglePauseState()
            }

            ACTION_CONFIRM_PENDING -> {
                val pending = JassiServiceState.snapshot.value.pendingConfirmation
                JassiServiceState.update { it.copy(pendingConfirmation = null) }
                if (pending != null) {
                    executeConfirmedAction(pending.action)
                }
            }

            ACTION_CANCEL_PENDING -> {
                JassiServiceState.update {
                    it.copy(
                        pendingConfirmation = null,
                        currentActionStatus = "Action Cancelled"
                    )
                }
                speakAndResumeLoop("Okay Boss, action cancelled.", JassiLanguage.ENGLISH)
            }

            ACTION_TOGGLE_MUTE -> {
                val nowMuted = !JassiServiceState.snapshot.value.isMuted
                JassiServiceState.update { it.copy(isMuted = nowMuted) }
                if (nowMuted) {
                    ttsManager.stop()
                }
                updateNotificationIfRunning()
            }

            ACTION_SPEAK_TEXT -> {
                val text = intent.getStringExtra(EXTRA_SPEAK_TEXT).orEmpty()
                val langOrdinal = intent.getIntExtra(
                    EXTRA_SPEAK_LANG_ORDINAL,
                    JassiLanguage.ENGLISH.ordinal
                )
                val lang = JassiLanguage.entries.getOrElse(langOrdinal) { JassiLanguage.ENGLISH }
                val snap = JassiServiceState.snapshot.value
                if (text.isNotEmpty() && !snap.isMuted) {
                    ttsManager.speak(text, lang, snap.voiceSpeed, snap.voiceVolume)
                }
            }

            ACTION_SET_VOICE_SETTINGS -> {
                val speed = intent.getFloatExtra(EXTRA_VOICE_SPEED, JassiServiceState.snapshot.value.voiceSpeed)
                val volume = intent.getFloatExtra(EXTRA_VOICE_VOLUME, JassiServiceState.snapshot.value.voiceVolume)
                JassiServiceState.update {
                    it.copy(
                        voiceSpeed = speed.coerceIn(0.7f, 1.4f),
                        voiceVolume = volume.coerceIn(0f, 1f)
                    )
                }
            }

            ACTION_SUBMIT_TEXT_QUERY -> {
                val query = intent.getStringExtra(EXTRA_QUERY_TEXT).orEmpty().trim()
                if (query.isNotEmpty()) {
                    processUserQuery(query)
                }
            }

            ACTION_RESET_SESSION -> {
                ttsManager.stop()
                geminiRepository.resetSession()
                JassiServiceState.clearConversation()
            }
        }

        return START_NOT_STICKY
    }

    private fun startDirectListening() {
        if (JassiServiceState.snapshot.value.isPaused) return
        ttsManager.stop()
        val language = JassiServiceState.snapshot.value.language
        JassiServiceState.update {
            it.copy(
                micState = MicState.LISTENING,
                handsFreeActive = true,
                isPaused = false,
                errorBanner = null,
                interimTranscript = "",
                currentActionStatus = "Listening for your command…"
            )
        }
        updateNotificationIfRunning()

        wakeDetector.startDirectCapture(
            language = language,
            onFinalTranscript = { transcript ->
                processUserQuery(transcript)
            },
            onInterimTranscript = { partial ->
                JassiServiceState.update { it.copy(interimTranscript = partial) }
            },
            onAudioLevelChanged = { level ->
                JassiServiceState.update { it.copy(audioLevel = level) }
            },
            onError = { message, fatal ->
                val state = JassiServiceState.snapshot.value
                val isNetworkError = message.contains("network", ignoreCase = true)
                if (!fatal && state.handsFreeActive && !state.isThinking && !state.isSpeaking) {
                    if (isNetworkError) {
                        networkRetryCount += 1
                        if (networkRetryCount <= 3) {
                            val backoffMs = 600L * (1 shl (networkRetryCount - 1))
                            JassiServiceState.update {
                                it.copy(errorBanner = "Temporary network issue. Reconnecting ($networkRetryCount/3)…")
                            }
                            serviceScope.launch {
                                delay(backoffMs)
                                if (JassiServiceState.snapshot.value.handsFreeActive &&
                                    !JassiServiceState.snapshot.value.isThinking
                                ) {
                                    startDirectListening()
                                }
                            }
                        } else {
                            JassiServiceState.update {
                                it.copy(
                                    micState = MicState.ERROR,
                                    handsFreeActive = false,
                                    wakeModeEnabled = false,
                                    errorBanner = "Network disconnected. Tap START VOICE when your connection returns.",
                                    audioLevel = 0f,
                                    interimTranscript = ""
                                )
                            }
                            stopListeningAndKeepError()
                        }
                    } else {
                        networkRetryCount = 0
                        val retryDelay = if (
                            message.contains("busy", ignoreCase = true) ||
                            message.contains("code 5", ignoreCase = true) ||
                            message.contains("code 8", ignoreCase = true)
                        ) {
                            450L
                        } else {
                            250L
                        }
                        // Seamless auto-retry in hands-free mode on brief silence or busy recognizer
                        serviceScope.launch {
                            delay(retryDelay)
                            if (JassiServiceState.snapshot.value.handsFreeActive &&
                                !JassiServiceState.snapshot.value.isThinking &&
                                !JassiServiceState.snapshot.value.isSpeaking
                            ) {
                                startDirectListening()
                            }
                        }
                    }
                } else {
                    JassiServiceState.update {
                        it.copy(
                            micState = MicState.ERROR,
                            handsFreeActive = false,
                            wakeModeEnabled = false,
                            errorBanner = message,
                            audioLevel = 0f,
                            interimTranscript = ""
                        )
                    }
                    stopListeningAndKeepError()
                }
            }
        )
    }

    private fun startWakeStandby() {
        ttsManager.stop()
        val language = JassiServiceState.snapshot.value.language
        JassiServiceState.update {
            it.copy(
                micState = MicState.WAKE_STANDBY,
                wakeModeEnabled = true,
                errorBanner = null,
                interimTranscript = ""
            )
        }
        updateNotificationIfRunning()

        wakeDetector.startWakeStandby(
            language = language,
            onWakeDetected = { inlineCommand ->
                if (inlineCommand == null) {
                    JassiServiceState.update { it.copy(micState = MicState.LISTENING) }
                    updateNotificationIfRunning()
                } else {
                    processUserQuery(inlineCommand)
                }
            },
            onInterimTranscript = { partial ->
                JassiServiceState.update { it.copy(interimTranscript = partial) }
            },
            onAudioLevelChanged = { level ->
                JassiServiceState.update { it.copy(audioLevel = level) }
            },
            onError = { message, fatal ->
                JassiServiceState.update {
                    it.copy(
                        micState = MicState.ERROR,
                        wakeModeEnabled = false,
                        handsFreeActive = false,
                        errorBanner = message,
                        audioLevel = 0f,
                        interimTranscript = ""
                    )
                }
                if (fatal) {
                    stopListeningAndKeepError()
                }
            }
        )
    }

    private fun isVoiceStopCommand(text: String): Boolean {
        val lower = text.trim().lowercase(Locale.ROOT)
        return listOf(
            "band ho jao jassi",
            "jassi band karo",
            "stop voice chat",
            "voice chat band karo",
            "stop listening",
            "goodbye jassi",
            "बंद हो जाओ जस्सी",
            "जस्सी बंद करो",
            "वॉइस चैट बंद करो"
        ).any { lower.contains(it) }
    }

    private fun togglePauseState() {
        val snap = JassiServiceState.snapshot.value
        if (!snap.handsFreeActive && !snap.wakeModeEnabled) return
        if (snap.isPaused) {
            JassiServiceState.update {
                it.copy(
                    isPaused = false,
                    currentActionStatus = "Listening Resumed"
                )
            }
            if (snap.handsFreeActive) startDirectListening()
            else if (snap.wakeModeEnabled) startWakeStandby()
        } else {
            wakeDetector.stopImmediately()
            ttsManager.stop()
            JassiServiceState.update {
                it.copy(
                    isPaused = true,
                    micState = MicState.OFF,
                    audioLevel = 0f,
                    interimTranscript = "",
                    currentActionStatus = "Voice Listening Paused"
                )
            }
        }
        updateNotificationIfRunning()
    }

    private fun speakAndResumeLoop(text: String, language: JassiLanguage) {
        lastSpokenText = text
        val currentState = JassiServiceState.snapshot.value
        val resumeLoop: () -> Unit = {
            lastSpokenEndedAtMs = System.currentTimeMillis()
            serviceScope.launch {
                delay(550L)
                val afterSpeak = JassiServiceState.snapshot.value
                if (afterSpeak.isPaused) return@launch
                when {
                    afterSpeak.handsFreeActive -> startDirectListening()
                    afterSpeak.wakeModeEnabled -> startWakeStandby()
                }
            }
        }
        if (!currentState.isMuted && currentState.voiceVolume > 0.01f) {
            ttsManager.speak(
                markdownText = text,
                language = language,
                speechRate = currentState.voiceSpeed,
                volume = currentState.voiceVolume
            ) {
                resumeLoop()
            }
        } else {
            resumeLoop()
        }
    }

    private fun executeConfirmedAction(action: VoiceAction) {
        when (action) {
            is VoiceAction.DeviceOpenApp -> {
                val installed = DeviceIntegrationManager.queryLaunchableApps(this, limit = 60)
                val target = installed.firstOrNull {
                    it.label.contains(action.appName, ignoreCase = true) ||
                        it.packageName.contains(action.appName, ignoreCase = true)
                }
                val result = if (target != null) {
                    DeviceIntegrationManager.openInstalledApp(this, target.packageName)
                } else {
                    DeviceActionResult.Failure(
                        "${action.appName} is not installed or could not be launched on this phone."
                    )
                }
                val msg = when (result) {
                    is DeviceActionResult.Success -> result.message
                    is DeviceActionResult.Failure -> result.errorMessage
                }
                JassiServiceState.update {
                    it.copy(
                        activeTab = WorkspaceTab.DEVICE,
                        currentActionStatus = msg
                    )
                }
                speakAndResumeLoop(msg, JassiLanguage.ENGLISH)
            }

            is VoiceAction.DeviceOpenSetting -> {
                val settingAction = when (action.settingKey) {
                    "wifi" -> Settings.ACTION_WIFI_SETTINGS
                    "bluetooth" -> Settings.ACTION_BLUETOOTH_SETTINGS
                    "camera" -> MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA
                    else -> Settings.ACTION_SETTINGS
                }
                val result = DeviceIntegrationManager.openSupportedSetting(this, settingAction)
                val msg = when (result) {
                    is DeviceActionResult.Success -> "Opened ${action.label}."
                    is DeviceActionResult.Failure -> result.errorMessage
                }
                JassiServiceState.update {
                    it.copy(
                        activeTab = WorkspaceTab.DEVICE,
                        currentActionStatus = msg
                    )
                }
                speakAndResumeLoop(msg, JassiLanguage.ENGLISH)
            }

            is VoiceAction.DeviceSetAlarm -> {
                val result = DeviceIntegrationManager.setAlarm(
                    this,
                    action.hour,
                    action.minute,
                    action.label
                )
                val msg = when (result) {
                    is DeviceActionResult.Success -> result.message
                    is DeviceActionResult.Failure -> result.errorMessage
                }
                JassiServiceState.update {
                    it.copy(
                        activeTab = WorkspaceTab.DEVICE,
                        currentActionStatus = msg
                    )
                }
                speakAndResumeLoop(msg, JassiLanguage.ENGLISH)
            }

            is VoiceAction.ReminderCreate -> {
                val result = DeviceIntegrationManager.createCalendarReminder(
                    this,
                    action.title,
                    "Scheduled via JASSI AI voice (${action.dueTime})"
                )
                val msg = when (result) {
                    is DeviceActionResult.Success -> result.message
                    is DeviceActionResult.Failure -> result.errorMessage
                }
                JassiServiceState.update {
                    it.copy(
                        activeTab = WorkspaceTab.REMINDERS,
                        currentActionStatus = msg
                    )
                }
                speakAndResumeLoop(msg, JassiLanguage.ENGLISH)
            }

            is VoiceAction.ReminderDeleteCompleted -> {
                JassiServiceState.update {
                    it.copy(
                        activeTab = WorkspaceTab.REMINDERS,
                        currentActionStatus = "Opened Reminders to review & delete completed tasks"
                    )
                }
                speakAndResumeLoop(
                    "I opened Reminders so you can safely review and delete completed tasks.",
                    JassiLanguage.ENGLISH
                )
            }

            else -> Unit
        }
    }

    private fun isLikelySelfSpeakerEcho(transcript: String): Boolean {
        val now = System.currentTimeMillis()
        if (lastSpokenText.isEmpty() || (now - lastSpokenEndedAtMs) > 2600L) return false
        val normHeard = transcript.lowercase().replace(Regex("[^\\p{L}\\p{N}\\s]"), " ").trim()
        val normSpoken = lastSpokenText.lowercase().replace(Regex("[^\\p{L}\\p{N}\\s]"), " ").trim()
        if (normHeard.length >= 8 && normSpoken.contains(normHeard)) return true
        val spokenWords = normSpoken.split(Regex("\\s+")).filter { it.length >= 3 }.toSet()
        val heardWords = normHeard.split(Regex("\\s+")).filter { it.length >= 3 }
        if (heardWords.size < 3 || spokenWords.isEmpty()) return false
        val matches = heardWords.count { it in spokenWords }
        return matches.toFloat() / heardWords.size.toFloat() >= 0.7f
    }

    private fun processUserQuery(query: String) {
        if (isVoiceStopCommand(query)) {
            stopListeningAndShutdownService()
            return
        }
        val stateBefore = JassiServiceState.snapshot.value
        if (stateBefore.isSpeaking || isLikelySelfSpeakerEcho(query)) {
            if (stateBefore.handsFreeActive && !stateBefore.isSpeaking && !stateBefore.isThinking) {
                startDirectListening()
            }
            return
        }
        val now = System.currentTimeMillis()
        if (query.trim().equals(lastSubmittedQuery, ignoreCase = true) && (now - lastSubmittedAtMs) < 2500L) {
            Log.d(TAG, "Ignoring duplicate query within 2.5s; keeping hands-free loop alive")
            if (stateBefore.handsFreeActive && !stateBefore.isSpeaking && !stateBefore.isThinking && activeQueryJob?.isActive != true) {
                startDirectListening()
            }
            return
        }
        if (activeQueryJob?.isActive == true) {
            Log.d(TAG, "Query already in flight; skipping concurrent submission")
            return
        }

        lastSubmittedQuery = query.trim()
        lastSubmittedAtMs = now
        networkRetryCount = 0

        // Check if waiting for spoken Yes/No confirmation first
        val pending = stateBefore.pendingConfirmation
        if (pending != null) {
            when (VoiceCommandRouter.parseConfirmationReply(lastSubmittedQuery)) {
                true -> {
                    wakeDetector.stopImmediately()
                    JassiServiceState.update {
                        it.copy(
                            pendingConfirmation = null,
                            lastRecognizedSpeech = lastSubmittedQuery,
                            interimTranscript = ""
                        )
                    }
                    executeConfirmedAction(pending.action)
                    return
                }
                false -> {
                    wakeDetector.stopImmediately()
                    JassiServiceState.update {
                        it.copy(
                            pendingConfirmation = null,
                            lastRecognizedSpeech = lastSubmittedQuery,
                            interimTranscript = "",
                            currentActionStatus = "Action Cancelled"
                        )
                    }
                    speakAndResumeLoop("Okay Boss, action cancelled.", JassiLanguage.ENGLISH)
                    return
                }
                null -> Unit
            }
        }

        // Route natural voice commands across all 9 features
        val routed = VoiceCommandRouter.route(lastSubmittedQuery)
        JassiServiceState.update {
            it.copy(
                lastRecognizedSpeech = lastSubmittedQuery,
                currentActionStatus = routed.statusLabel
            )
        }

        if (routed.matched && routed.requiresConfirmation) {
            wakeDetector.stopImmediately()
            val prompt = routed.confirmationPrompt ?: "Please confirm before proceeding, Boss."
            JassiServiceState.update {
                it.copy(
                    pendingConfirmation = PendingVoiceConfirmation(
                        label = routed.statusLabel,
                        prompt = prompt,
                        action = routed.action
                    ),
                    interimTranscript = ""
                )
            }
            speakAndResumeLoop(prompt, JassiLanguage.ENGLISH)
            return
        }

        if (routed.matched) {
            wakeDetector.stopImmediately()
            when (val act = routed.action) {
                VoiceAction.VoiceListen -> {
                    speakAndResumeLoop("Ji Boss, main sun rahi hoon. Boliye.", JassiLanguage.HINDI)
                    return
                }
                VoiceAction.VoiceStop -> {
                    stopListeningAndShutdownService()
                    return
                }
                VoiceAction.VoicePause -> {
                    if (!stateBefore.isPaused) togglePauseState()
                    return
                }
                VoiceAction.VoiceMute -> {
                    JassiServiceState.update { it.copy(isMuted = true) }
                    ttsManager.stop()
                    return
                }
                VoiceAction.VoiceResume -> {
                    JassiServiceState.update { it.copy(isMuted = false, isPaused = false) }
                    speakAndResumeLoop("Voice resumed, Boss.", JassiLanguage.ENGLISH)
                    return
                }
                is VoiceAction.VoiceSpeed -> {
                    val next = if (act.faster) {
                        (stateBefore.voiceSpeed + 0.12f).coerceAtMost(1.35f)
                    } else {
                        (stateBefore.voiceSpeed - 0.12f).coerceAtLeast(0.75f)
                    }
                    JassiServiceState.update { it.copy(voiceSpeed = next) }
                    speakAndResumeLoop("Speaking speed adjusted.", JassiLanguage.ENGLISH)
                    return
                }
                is VoiceAction.PersonalitySetLanguage -> {
                    JassiServiceState.update { it.copy(language = act.language) }
                    val msg = when (act.language) {
                        JassiLanguage.HINDI -> "ठीक है बॉस, अब मैं हिंदी में बात करूँगी।"
                        JassiLanguage.NEPALI -> "हवस् बॉस, अब म नेपालीमा कुरा गर्नेछु।"
                        else -> "Okay Boss, I will speak in English now."
                    }
                    speakAndResumeLoop(msg, act.language)
                    return
                }
                VoiceAction.PersonalityRememberLanguage -> {
                    speakAndResumeLoop("Your language preference is active in JASSI Settings, Boss.", JassiLanguage.ENGLISH)
                    return
                }
                VoiceAction.PersonalityChangeVoice -> {
                    JassiServiceState.update { it.copy(activeTab = WorkspaceTab.SETTINGS) }
                    speakAndResumeLoop("Opened voice settings so you can adjust female voice speed and volume.", JassiLanguage.ENGLISH)
                    return
                }
                is VoiceAction.PersonalitySetStyle -> {
                    JassiServiceState.update { it.copy(personalityStyle = act.style) }
                    speakAndResumeLoop("Switched to ${act.style.label} speaking style.", JassiLanguage.ENGLISH)
                    return
                }
                is VoiceAction.OfflineToggle -> {
                    JassiServiceState.update {
                        it.copy(
                            offlineModeEnabled = act.enabled,
                            activeTab = WorkspaceTab.OFFLINE
                        )
                    }
                    val msg = if (act.enabled) {
                        "Offline mode enabled. Local calculator, time, notes, and reminders stay available."
                    } else {
                        "Online mode restored."
                    }
                    speakAndResumeLoop(msg, JassiLanguage.ENGLISH)
                    return
                }
                is VoiceAction.OfflineCalculate -> {
                    val reply = OfflineAssistantEngine.respondOffline(act.expression, stateBefore.language)
                    JassiServiceState.appendMessage(ChatMessage(isFromUser = true, text = lastSubmittedQuery))
                    JassiServiceState.appendMessage(ChatMessage(isFromUser = false, text = reply.text, detectedLanguage = reply.detectedLanguage))
                    JassiServiceState.update { it.copy(activeTab = WorkspaceTab.CHAT) }
                    speakAndResumeLoop(reply.text, reply.detectedLanguage)
                    return
                }
                VoiceAction.OfflineOpenNotes -> {
                    JassiServiceState.update { it.copy(activeTab = WorkspaceTab.NOTES) }
                    speakAndResumeLoop("Opened your saved notes, Boss.", JassiLanguage.ENGLISH)
                    return
                }
                VoiceAction.OfflineCheckConnection -> {
                    val isOnline = OfflineAssistantEngine.isNetworkOnline(this)
                    val msg = if (isOnline) {
                        "Internet connection is active and ready."
                    } else {
                        "No internet connection detected. You are currently offline."
                    }
                    speakAndResumeLoop(msg, JassiLanguage.ENGLISH)
                    return
                }
                is VoiceAction.InternetTime -> {
                    val sdf = SimpleDateFormat("hh:mm a", Locale.US).apply {
                        timeZone = TimeZone.getTimeZone(act.timeZoneId)
                    }
                    val msg = "The current time in ${act.zoneLabel} is ${sdf.format(Date())}."
                    JassiServiceState.update { it.copy(activeTab = WorkspaceTab.WEB_SEARCH) }
                    speakAndResumeLoop(msg, JassiLanguage.ENGLISH)
                    return
                }
                is VoiceAction.DocAnalyze -> {
                    JassiServiceState.update { it.copy(activeTab = WorkspaceTab.IMAGE) }
                    speakAndResumeLoop("Opened Document and Image Analysis. Please select a photo or PDF file.", JassiLanguage.ENGLISH)
                    return
                }
                VoiceAction.CodingOpen -> {
                    JassiServiceState.update { it.copy(activeTab = WorkspaceTab.CHAT) }
                    speakAndResumeLoop("Tell me what code to write, debug, or explain, Boss.", JassiLanguage.ENGLISH)
                    return
                }
                VoiceAction.ImageGenOpen -> {
                    JassiServiceState.update { it.copy(activeTab = WorkspaceTab.IMAGE_GEN) }
                    speakAndResumeLoop("Opened AI Image Generator. Describe the picture you want.", JassiLanguage.ENGLISH)
                    return
                }
                VoiceAction.ImageGenSave -> {
                    JassiServiceState.update { it.copy(activeTab = WorkspaceTab.IMAGE_GEN) }
                    speakAndResumeLoop("Opened AI Image Generator. Tap Save on your generated image to download it.", JassiLanguage.ENGLISH)
                    return
                }
                is VoiceAction.Clarify -> {
                    speakAndResumeLoop(act.prompt, JassiLanguage.ENGLISH)
                    return
                }
                VoiceAction.ReminderShow -> {
                    JassiServiceState.update { it.copy(activeTab = WorkspaceTab.REMINDERS) }
                    speakAndResumeLoop("Opened your Smart Reminders, Boss.", JassiLanguage.ENGLISH)
                    return
                }
                else -> Unit // Weather / Search / News / CodingGenerate / ImageGenCreate fall through to Gemini query
            }
        }

        val language = stateBefore.language
        Log.d(TAG, "Processing user voice query (length=${lastSubmittedQuery.length}, lang=$language)")

        wakeDetector.stopImmediately()
        JassiServiceState.appendMessage(
            ChatMessage(isFromUser = true, text = query)
        )
        JassiServiceState.update {
            it.copy(
                isThinking = true,
                interimTranscript = "",
                audioLevel = 0f,
                activeTab = WorkspaceTab.CHAT,
                micState = if (it.wakeModeEnabled) MicState.WAKE_STANDBY else MicState.OFF
            )
        }
        updateNotificationIfRunning()

        activeQueryJob = serviceScope.launch {
            val result = if (JassiServiceState.snapshot.value.offlineModeEnabled || !OfflineAssistantEngine.isNetworkOnline(this@JassiVoiceService)) {
                val off = OfflineAssistantEngine.respondOffline(query, language)
                GeminiResult.Success(off.text, off.detectedLanguage)
            } else {
                geminiRepository.askJassi(query, language)
            }

            val replyText: String
            val replyLang: JassiLanguage

            when (result) {
                is GeminiResult.Success -> {
                    replyText = result.reply
                    replyLang = result.detectedLanguage
                    JassiServiceState.appendMessage(
                        ChatMessage(
                            isFromUser = false,
                            text = replyText,
                            detectedLanguage = replyLang
                        )
                    )
                }
                is GeminiResult.Failure -> {
                    replyText = result.errorMessage
                    replyLang = JassiLanguage.HINDI
                    JassiServiceState.appendMessage(
                        ChatMessage(
                            isFromUser = false,
                            text = replyText,
                            detectedLanguage = replyLang,
                            isError = true
                        )
                    )
                }
            }

            JassiServiceState.update {
                it.copy(
                    isThinking = false,
                    currentActionStatus = "Ready"
                )
            }
            speakAndResumeLoop(replyText, replyLang)
        }
    }

    private fun stopListeningAndShutdownService() {
        activeQueryJob?.cancel()
        wakeDetector.stopImmediately()
        ttsManager.stop()
        releaseWakeLock()
        JassiServiceState.update {
            it.copy(
                micState = MicState.OFF,
                handsFreeActive = false,
                wakeModeEnabled = false,
                isThinking = false,
                audioLevel = 0f,
                interimTranscript = ""
            )
        }
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    private fun stopListeningAndKeepError() {
        wakeDetector.stopImmediately()
        releaseWakeLock()
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    private fun promoteToForeground(title: String, text: String) {
        val notification = buildNotification(title, text)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ServiceCompat.startForeground(
                this,
                NOTIFICATION_ID,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
            )
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }
    }

    private fun updateNotificationIfRunning() {
        val state = JassiServiceState.snapshot.value
        if (state.micState == MicState.OFF &&
            !state.handsFreeActive &&
            !state.wakeModeEnabled &&
            !state.isThinking
        ) {
            return
        }
        val (title, text) = when {
            state.isThinking -> "JASSI AI · Thinking" to "Processing your question, Boss..."
            state.isSpeaking -> "JASSI AI · Speaking" to "Speaking answer aloud (auto-listen next)"
            state.handsFreeActive ->
                "JASSI AI · Hands-Free Active" to "Listening for your voice..."
            state.micState == MicState.WAKE_STANDBY ->
                "JASSI AI · Wake Mode Active" to "Say \"Hey Jassi\" anytime (screen lock ready)"
            else -> "JASSI AI · Voice Service" to "Microphone ready"
        }
        val manager = getSystemService(android.app.NotificationManager::class.java)
        manager?.notify(NOTIFICATION_ID, buildNotification(title, text))
    }

    private fun buildNotification(title: String, text: String): Notification {
        val openAppIntent = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val startListeningIntent = PendingIntent.getService(
            this,
            1,
            Intent(this, JassiVoiceService::class.java).apply { action = ACTION_START_DIRECT },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val stopListeningIntent = PendingIntent.getService(
            this,
            2,
            Intent(this, JassiVoiceService::class.java).apply { action = ACTION_STOP_LISTENING },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_btn_speak_now)
            .setContentTitle(title)
            .setContentText(text)
            .setContentIntent(openAppIntent)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .addAction(
                android.R.drawable.ic_btn_speak_now,
                "START VOICE CHAT",
                startListeningIntent
            )
            .addAction(
                android.R.drawable.ic_media_pause,
                "STOP VOICE CHAT",
                stopListeningIntent
            )
            .build()
    }

    private fun acquireWakeLock() {
        if (wakeLock?.isHeld == true) return
        val pm = getSystemService(POWER_SERVICE) as PowerManager
        wakeLock = pm.newWakeLock(
            PowerManager.PARTIAL_WAKE_LOCK,
            "JassiAI::VoiceServiceWakeLock"
        ).apply {
            setReferenceCounted(false)
            acquire(60 * 60 * 1000L)
        }
    }

    private fun releaseWakeLock() {
        try {
            if (wakeLock?.isHeld == true) {
                wakeLock?.release()
            }
        } catch (_: Exception) {
        }
        wakeLock = null
    }

    private fun hasMicPermission(): Boolean {
        return ContextCompat.checkSelfPermission(
            this,
            Manifest.permission.RECORD_AUDIO
        ) == PackageManager.PERMISSION_GRANTED
    }

    private fun reportPermissionMissing() {
        JassiServiceState.update {
            it.copy(
                micState = MicState.ERROR,
                handsFreeActive = false,
                wakeModeEnabled = false,
                errorBanner = "RECORD_AUDIO permission is required before JASSI AI can listen."
            )
        }
        stopSelf()
    }

    override fun onDestroy() {
        activeQueryJob?.cancel()
        wakeDetector.stopImmediately()
        ttsManager.shutdown()
        releaseWakeLock()
        serviceScope.cancel()
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    companion object {
        private const val TAG = "JassiVoiceService"
        const val CHANNEL_ID = "jassi_voice_channel"
        const val NOTIFICATION_ID = 1001

        const val ACTION_START_DIRECT = "com.jassi.ai.action.START_DIRECT"
        const val ACTION_START_WAKE_MODE = "com.jassi.ai.action.START_WAKE_MODE"
        const val ACTION_STOP_LISTENING = "com.jassi.ai.action.STOP_LISTENING"
        const val ACTION_STOP_SPEAKING = "com.jassi.ai.action.STOP_SPEAKING"
        const val ACTION_TOGGLE_PAUSE = "com.jassi.ai.action.TOGGLE_PAUSE"
        const val ACTION_CONFIRM_PENDING = "com.jassi.ai.action.CONFIRM_PENDING"
        const val ACTION_CANCEL_PENDING = "com.jassi.ai.action.CANCEL_PENDING"
        const val ACTION_TOGGLE_MUTE = "com.jassi.ai.action.TOGGLE_MUTE"
        const val ACTION_SPEAK_TEXT = "com.jassi.ai.action.SPEAK_TEXT"
        const val ACTION_SUBMIT_TEXT_QUERY = "com.jassi.ai.action.SUBMIT_TEXT_QUERY"
        const val ACTION_RESET_SESSION = "com.jassi.ai.action.RESET_SESSION"
        const val ACTION_SET_VOICE_SETTINGS = "com.jassi.ai.action.SET_VOICE_SETTINGS"

        const val EXTRA_SPEAK_TEXT = "extra_speak_text"
        const val EXTRA_SPEAK_LANG_ORDINAL = "extra_speak_lang_ordinal"
        const val EXTRA_QUERY_TEXT = "extra_query_text"
        const val EXTRA_VOICE_SPEED = "extra_voice_speed"
        const val EXTRA_VOICE_VOLUME = "extra_voice_volume"

        fun sendCommand(context: Context, action: String) {
            val intent = Intent(context, JassiVoiceService::class.java).apply {
                this.action = action
            }
            if (action == ACTION_START_DIRECT || action == ACTION_START_WAKE_MODE) {
                ContextCompat.startForegroundService(context, intent)
            } else {
                context.startService(intent)
            }
        }
    }
}
