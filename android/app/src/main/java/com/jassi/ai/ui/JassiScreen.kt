package com.jassi.ai.ui

import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.Send
import androidx.compose.material.icons.automirrored.rounded.VolumeOff
import androidx.compose.material.icons.automirrored.rounded.VolumeUp
import androidx.compose.material.icons.rounded.Apps
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.Calculate
import androidx.compose.material.icons.rounded.ChatBubble
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.EditNote
import androidx.compose.material.icons.rounded.Hearing
import androidx.compose.material.icons.rounded.Image
import androidx.compose.material.icons.rounded.Info
import androidx.compose.material.icons.rounded.Mic
import androidx.compose.material.icons.rounded.MicOff
import androidx.compose.material.icons.rounded.CloudSync
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.Notifications
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.PhoneAndroid
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material.icons.rounded.Stop
import androidx.compose.material.icons.rounded.Warning
import androidx.compose.material.icons.rounded.WifiOff
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.jassi.ai.model.ChatMessage
import com.jassi.ai.model.JassiLanguage
import com.jassi.ai.model.MicState
import com.jassi.ai.model.WorkspaceTab
import com.jassi.ai.service.JassiUiSnapshot
import com.jassi.ai.ui.components.AiImageGeneratorPanel
import com.jassi.ai.ui.components.CalculatorPanel
import com.jassi.ai.ui.components.CreatorsSafetyDialog
import com.jassi.ai.ui.components.DeviceControlPanel
import com.jassi.ai.ui.components.HolographicOrb
import com.jassi.ai.ui.components.ImageVisionPanel
import com.jassi.ai.ui.components.MoreCreatorsPanel
import com.jassi.ai.ui.components.MultiDeviceSyncPanel
import com.jassi.ai.ui.components.NineFeatureCardsGrid
import com.jassi.ai.ui.components.NotesPanel
import com.jassi.ai.ui.components.OfflineModePanel
import com.jassi.ai.ui.components.PrivacySecurityPanel
import com.jassi.ai.ui.components.RemindersPanel
import com.jassi.ai.ui.components.SettingsPanel
import com.jassi.ai.ui.components.SystemInfoPanel
import com.jassi.ai.ui.components.VoiceWaveform
import com.jassi.ai.ui.components.WebSearchPanel
import com.jassi.ai.ui.theme.JassiColors

private val STARTER_QUESTIONS = listOf(
    "Who created you?",
    "तुम्हें किसने बनाया?",
    "Solve 2x² - 5x - 3 = 0",
    "नेपालको इतिहास बताउनुहोस्"
)

@Composable
fun JassiScreen(
    snapshot: JassiUiSnapshot,
    viewModel: JassiViewModel,
    onRequestDirectListening: () -> Unit,
    onRequestWakeModeToggle: () -> Unit,
    onOpenAppSettings: () -> Unit
) {
    var inputText by rememberSaveable { mutableStateOf("") }
    var showCreatorsDialog by rememberSaveable { mutableStateOf(false) }
    val activeTab = snapshot.activeTab
    val listState = rememberLazyListState()
    val phase = viewModel.computePhase(snapshot)

    val isMicActive = snapshot.handsFreeActive ||
        snapshot.wakeModeEnabled ||
        snapshot.micState == MicState.LISTENING ||
        snapshot.micState == MicState.WAKE_STANDBY ||
        snapshot.micState == MicState.REQUESTING_PERMISSION

    LaunchedEffect(snapshot.messages.size, snapshot.isThinking, activeTab) {
        if (activeTab == WorkspaceTab.CHAT && snapshot.messages.isNotEmpty()) {
            listState.animateScrollToItem(snapshot.messages.lastIndex)
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(
                Brush.verticalGradient(
                    colors = listOf(
                        Color(0xFF030B14),
                        JassiColors.ObsidianBg,
                        JassiColors.ObsidianBg
                    )
                )
            )
            .statusBarsPadding()
            .navigationBarsPadding()
            .imePadding()
    ) {
        // Top Header Bar
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 10.dp)
        ) {
            Text(
                text = "JASSI AI",
                color = JassiColors.CyanPrimary,
                fontSize = 19.sp,
                fontWeight = FontWeight.Bold,
                letterSpacing = 1.2.sp
            )

            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                IconButton(
                    onClick = { showCreatorsDialog = true },
                    modifier = Modifier.size(44.dp)
                ) {
                    Icon(
                        imageVector = Icons.Rounded.Info,
                        contentDescription = "About JASSI AI",
                        tint = JassiColors.TextMuted
                    )
                }

                OutlinedButton(
                    onClick = { viewModel.resetConversation() },
                    border = BorderStroke(1.dp, JassiColors.CyanBorder),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
                    modifier = Modifier.height(38.dp)
                ) {
                    Icon(
                        imageVector = Icons.Rounded.Refresh,
                        contentDescription = null,
                        tint = JassiColors.CyanPrimary,
                        modifier = Modifier.size(16.dp)
                    )
                    Spacer(modifier = Modifier.width(6.dp))
                    Text(
                        text = "New Chat",
                        color = JassiColors.TextPrimary,
                        fontSize = 12.sp,
                        maxLines = 1
                    )
                }
            }
        }

        HorizontalDivider(color = JassiColors.CyanBorder, thickness = 1.dp)

        // Voice Stage Card + Chat History
        LazyColumn(
            state = listState,
            contentPadding = PaddingValues(horizontal = 16.dp, vertical = 14.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
            modifier = Modifier
                .weight(1f)
                .fillMaxWidth()
        ) {
            // Hero Holographic Orb & Voice Controls
            item(key = "voice-stage") {
                Surface(
                    color = JassiColors.SurfaceCard,
                    shape = RoundedCornerShape(22.dp),
                    border = BorderStroke(1.dp, JassiColors.CyanBorder),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        modifier = Modifier.padding(16.dp)
                    ) {
                        Column(
                            horizontalAlignment = Alignment.CenterHorizontally,
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text(
                                text = "Hello Boss",
                                color = JassiColors.TextPrimary,
                                fontSize = 24.sp,
                                fontWeight = FontWeight.Bold
                            )
                            Spacer(modifier = Modifier.height(2.dp))
                            Text(
                                text = "Female Voice AI · हिन्दी · नेपाली · English",
                                color = JassiColors.TextMuted,
                                fontSize = 11.sp,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }

                        Spacer(modifier = Modifier.height(6.dp))

                        HolographicOrb(
                            phase = phase,
                            audioLevel = snapshot.audioLevel,
                            onClick = {
                                if (isMicActive) {
                                    viewModel.stopListeningImmediately()
                                } else {
                                    onRequestDirectListening()
                                }
                            }
                        )

                        VoiceWaveform(
                            phase = phase,
                            audioLevel = snapshot.audioLevel,
                            modifier = Modifier.padding(horizontal = 8.dp)
                        )

                        Spacer(modifier = Modifier.height(10.dp))

                        // Explicit Microphone & Speaking Status Indicator
                        MicStatusBanner(
                            micState = snapshot.micState,
                            isThinking = snapshot.isThinking,
                            isSpeaking = snapshot.isSpeaking,
                            isMicActive = isMicActive,
                            onStopListening = { viewModel.stopListeningImmediately() }
                        )

                        Spacer(modifier = Modifier.height(6.dp))

                        Text(
                            text = snapshot.currentActionStatus,
                            color = JassiColors.CyanBright,
                            fontSize = 11.sp,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )

                        if (snapshot.lastRecognizedSpeech.isNotEmpty() || snapshot.interimTranscript.isNotEmpty()) {
                            Spacer(modifier = Modifier.height(4.dp))
                            Surface(
                                color = JassiColors.CyanPrimary.copy(alpha = 0.1f),
                                shape = RoundedCornerShape(10.dp),
                                border = BorderStroke(1.dp, JassiColors.CyanBorder),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Text(
                                    text = if (snapshot.interimTranscript.isNotEmpty()) {
                                        "Hearing: \"${snapshot.interimTranscript}\""
                                    } else {
                                        "Heard: \"${snapshot.lastRecognizedSpeech}\""
                                    },
                                    color = JassiColors.TextPrimary,
                                    fontSize = 11.sp,
                                    maxLines = 2,
                                    overflow = TextOverflow.Ellipsis,
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp)
                                )
                            }
                        }

                        if (snapshot.errorBanner != null) {
                            Spacer(modifier = Modifier.height(8.dp))
                            ErrorAlertBanner(
                                message = snapshot.errorBanner,
                                onOpenSettings = onOpenAppSettings,
                                onDismiss = { viewModel.dismissError() }
                            )
                        }

                        Spacer(modifier = Modifier.height(10.dp))

                        // Listening Toggle ("Hey Jassi" Wake Mode) + Mute Button
                        Row(
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            OutlinedButton(
                                onClick = onRequestWakeModeToggle,
                                border = BorderStroke(
                                    1.dp,
                                    if (snapshot.wakeModeEnabled) JassiColors.CyanPrimary else JassiColors.CyanBorder
                                ),
                                colors = ButtonDefaults.outlinedButtonColors(
                                    containerColor = if (snapshot.wakeModeEnabled) {
                                        JassiColors.CyanPrimary.copy(alpha = 0.16f)
                                    } else {
                                        JassiColors.SurfaceElevated
                                    }
                                ),
                                modifier = Modifier
                                    .weight(1f)
                                    .height(46.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.Hearing,
                                    contentDescription = null,
                                    tint = JassiColors.CyanPrimary,
                                    modifier = Modifier.size(18.dp)
                                )
                                Spacer(modifier = Modifier.width(6.dp))
                                Text(
                                    text = if (snapshot.wakeModeEnabled) "Hey Jassi: On" else "Hey Jassi: Off",
                                    color = JassiColors.TextPrimary,
                                    fontSize = 12.sp,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }

                            OutlinedButton(
                                onClick = { viewModel.toggleMute() },
                                border = BorderStroke(
                                    1.dp,
                                    if (snapshot.isMuted) JassiColors.AmberWarn else JassiColors.CyanBorder
                                ),
                                colors = ButtonDefaults.outlinedButtonColors(
                                    containerColor = if (snapshot.isMuted) {
                                        JassiColors.AmberWarn.copy(alpha = 0.16f)
                                    } else {
                                        JassiColors.SurfaceElevated
                                    }
                                ),
                                modifier = Modifier
                                    .weight(1f)
                                    .height(46.dp)
                            ) {
                                Icon(
                                    imageVector = if (snapshot.isMuted) {
                                        Icons.AutoMirrored.Rounded.VolumeOff
                                    } else {
                                        Icons.AutoMirrored.Rounded.VolumeUp
                                    },
                                    contentDescription = null,
                                    tint = if (snapshot.isMuted) JassiColors.AmberWarn else JassiColors.CyanPrimary,
                                    modifier = Modifier.size(18.dp)
                                )
                                Spacer(modifier = Modifier.width(6.dp))
                                Text(
                                    text = if (snapshot.isMuted) "RESUME SPEAKER" else "MUTE SPEAKER",
                                    color = JassiColors.TextPrimary,
                                    fontSize = 11.sp,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                        }

                        Spacer(modifier = Modifier.height(8.dp))

                        // Dedicated Pause/Resume + START/STOP VOICE CHAT Buttons
                        if (isMicActive) {
                            Row(
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                OutlinedButton(
                                    onClick = { viewModel.togglePauseListening() },
                                    border = BorderStroke(
                                        1.dp,
                                        if (snapshot.isPaused) JassiColors.AmberWarn else JassiColors.CyanBorder
                                    ),
                                    shape = RoundedCornerShape(12.dp),
                                    modifier = Modifier
                                        .weight(1f)
                                        .height(48.dp)
                                ) {
                                    Icon(
                                        imageVector = if (snapshot.isPaused) Icons.Rounded.PlayArrow else Icons.Rounded.Pause,
                                        contentDescription = null,
                                        tint = if (snapshot.isPaused) JassiColors.AmberWarn else JassiColors.CyanPrimary,
                                        modifier = Modifier.size(18.dp)
                                    )
                                    Spacer(modifier = Modifier.width(6.dp))
                                    Text(
                                        text = if (snapshot.isPaused) "RESUME" else "PAUSE",
                                        color = JassiColors.TextPrimary,
                                        fontWeight = FontWeight.SemiBold,
                                        fontSize = 12.sp
                                    )
                                }

                                Button(
                                    onClick = { viewModel.stopListeningImmediately() },
                                    colors = ButtonDefaults.buttonColors(
                                        containerColor = JassiColors.DangerRed,
                                        contentColor = Color.White
                                    ),
                                    shape = RoundedCornerShape(12.dp),
                                    modifier = Modifier
                                        .weight(1.4f)
                                        .height(48.dp)
                                ) {
                                    Icon(
                                        imageVector = Icons.Rounded.Stop,
                                        contentDescription = null,
                                        modifier = Modifier.size(18.dp)
                                    )
                                    Spacer(modifier = Modifier.width(6.dp))
                                    Text(
                                        text = "STOP VOICE CHAT",
                                        fontWeight = FontWeight.SemiBold,
                                        fontSize = 12.sp,
                                        maxLines = 1
                                    )
                                }
                            }
                        } else {
                            Button(
                                onClick = onRequestDirectListening,
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = JassiColors.CyanPrimary,
                                    contentColor = JassiColors.ObsidianBg
                                ),
                                shape = RoundedCornerShape(12.dp),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(48.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.Mic,
                                    contentDescription = null,
                                    modifier = Modifier.size(18.dp)
                                )
                                Spacer(modifier = Modifier.width(8.dp))
                                Text(
                                    text = "START VOICE CHAT",
                                    fontWeight = FontWeight.SemiBold,
                                    fontSize = 14.sp
                                )
                            }
                        }

                        Spacer(modifier = Modifier.height(10.dp))

                        // Language Switcher
                        LanguageBar(
                            selected = snapshot.language,
                            onSelect = { viewModel.setLanguage(it) }
                        )

                        Spacer(modifier = Modifier.height(10.dp))

                        // Live System Information Panel
                        SystemInfoPanel(
                            language = snapshot.language,
                            micState = snapshot.micState
                        )
                    }
                }
            }

            // 9 Core Feature Cards Grid
            item(key = "nine-feature-cards") {
                NineFeatureCardsGrid(
                    activeTab = activeTab,
                    onSelectTab = { viewModel.setActiveTab(it) }
                )
            }

            // Module Navigation Strip
            item(key = "workspace-tabs") {
                WorkspaceTabBar(
                    selectedTab = activeTab,
                    onSelectTab = { viewModel.setActiveTab(it) }
                )
            }

            when (activeTab) {
                WorkspaceTab.CHAT -> {
                    // Chat History Items
                    items(items = snapshot.messages, key = { it.id }) { msg ->
                        ChatMessageCard(
                            message = msg,
                            isSpeaking = snapshot.isSpeaking,
                            onSpeak = { viewModel.speakMessage(msg.text, msg.detectedLanguage) },
                            onStopSpeaking = { viewModel.stopSpeaking() }
                        )
                    }

                    // Interim Voice Transcription Preview
                    if (snapshot.interimTranscript.isNotEmpty()) {
                        item(key = "interim-transcript") {
                            Column(
                                horizontalAlignment = Alignment.End,
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Text(
                                    text = "Hearing voice input…",
                                    color = JassiColors.CyanPrimary,
                                    fontSize = 11.sp
                                )
                                Spacer(modifier = Modifier.height(4.dp))
                                Surface(
                                    color = JassiColors.CyanPrimary.copy(alpha = 0.12f),
                                    shape = RoundedCornerShape(14.dp),
                                    border = BorderStroke(1.dp, JassiColors.CyanPrimary.copy(alpha = 0.4f))
                                ) {
                                    Text(
                                        text = snapshot.interimTranscript,
                                        color = JassiColors.CyanBright,
                                        fontSize = 14.sp,
                                        modifier = Modifier.padding(12.dp)
                                    )
                                }
                            }
                        }
                    }

                    // Thinking Indicator
                    if (snapshot.isThinking) {
                        item(key = "thinking-indicator") {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(10.dp),
                                modifier = Modifier.padding(vertical = 4.dp)
                            ) {
                                CircularProgressIndicator(
                                    color = JassiColors.CyanPrimary,
                                    strokeWidth = 2.dp,
                                    modifier = Modifier.size(18.dp)
                                )
                                Text(
                                    text = "JASSI AI is thinking…",
                                    color = JassiColors.CyanBright,
                                    fontSize = 13.sp
                                )
                            }
                        }
                    }

                    // Starter Prompts when fresh
                    if (snapshot.messages.size <= 1 && !snapshot.isThinking) {
                        item(key = "starter-prompts") {
                            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                Text(
                                    text = "Quick Prompts",
                                    color = JassiColors.TextMuted,
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.Medium
                                )
                                STARTER_QUESTIONS.forEach { prompt ->
                                    Surface(
                                        color = JassiColors.SurfaceElevated,
                                        shape = RoundedCornerShape(12.dp),
                                        border = BorderStroke(1.dp, JassiColors.CyanBorder),
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .clickable { viewModel.sendTextQuery(prompt) }
                                    ) {
                                        Text(
                                            text = prompt,
                                            color = JassiColors.TextPrimary,
                                            fontSize = 13.sp,
                                            modifier = Modifier.padding(horizontal = 14.dp, vertical = 12.dp)
                                        )
                                    }
                                }
                            }
                        }
                    }
                }

                WorkspaceTab.OFFLINE -> {
                    item(key = "module-offline") {
                        OfflineModePanel(
                            language = snapshot.language,
                            onSpeakOfflineReply = { reply, lang ->
                                viewModel.speakMessage(reply, lang)
                            }
                        )
                    }
                }

                WorkspaceTab.PRIVACY -> {
                    item(key = "module-privacy") {
                        PrivacySecurityPanel()
                    }
                }

                WorkspaceTab.SYNC -> {
                    item(key = "module-sync") {
                        MultiDeviceSyncPanel()
                    }
                }

                WorkspaceTab.DEVICE -> {
                    item(key = "module-device") {
                        DeviceControlPanel()
                    }
                }

                WorkspaceTab.IMAGE -> {
                    item(key = "module-image") {
                        ImageVisionPanel(
                            language = snapshot.language,
                            onSpeakResult = { reply, lang ->
                                viewModel.speakMessage(reply, lang)
                            }
                        )
                    }
                }

                WorkspaceTab.IMAGE_GEN -> {
                    item(key = "module-imagegen") {
                        AiImageGeneratorPanel()
                    }
                }

                WorkspaceTab.CALCULATOR -> {
                    item(key = "module-calculator") {
                        CalculatorPanel(
                            onExplainInChat = { prompt ->
                                viewModel.setActiveTab(WorkspaceTab.CHAT)
                                viewModel.sendTextQuery(prompt)
                            }
                        )
                    }
                }

                WorkspaceTab.WEB_SEARCH -> {
                    item(key = "module-search") {
                        WebSearchPanel(
                            onRunSearchQuery = { query ->
                                viewModel.setActiveTab(WorkspaceTab.CHAT)
                                viewModel.sendTextQuery(query)
                            }
                        )
                    }
                }

                WorkspaceTab.NOTES -> {
                    item(key = "module-notes") {
                        NotesPanel()
                    }
                }

                WorkspaceTab.REMINDERS -> {
                    item(key = "module-reminders") {
                        RemindersPanel()
                    }
                }

                WorkspaceTab.SETTINGS -> {
                    item(key = "module-settings") {
                        SettingsPanel(
                            handsFreeActive = snapshot.handsFreeActive,
                            wakeModeEnabled = snapshot.wakeModeEnabled,
                            isMuted = snapshot.isMuted,
                            voiceSpeed = snapshot.voiceSpeed,
                            voiceVolume = snapshot.voiceVolume,
                            selectedLanguage = snapshot.language,
                            selectedPersonality = snapshot.personalityStyle,
                            onToggleHandsFree = {
                                if (snapshot.handsFreeActive) {
                                    viewModel.stopListeningImmediately()
                                } else {
                                    onRequestDirectListening()
                                }
                            },
                            onToggleWakeMode = onRequestWakeModeToggle,
                            onToggleMute = { viewModel.toggleMute() },
                            onVoiceSpeedChange = { viewModel.setVoiceSpeed(it) },
                            onVoiceVolumeChange = { viewModel.setVoiceVolume(it) },
                            onSelectLanguage = { viewModel.setLanguage(it) },
                            onSelectPersonality = { viewModel.setPersonalityStyle(it) },
                            onResetChat = {
                                viewModel.resetConversation()
                                viewModel.setActiveTab(WorkspaceTab.CHAT)
                            },
                            onOpenAppSettings = onOpenAppSettings
                        )
                    }
                }

                WorkspaceTab.MORE -> {
                    item(key = "module-more") {
                        MoreCreatorsPanel()
                    }
                }
            }
        }

        // Bottom Message Input Bar (only in Chat tab so tool modules have full workspace)
        if (activeTab == WorkspaceTab.CHAT) {
            Surface(
                color = JassiColors.SurfaceCard,
                border = BorderStroke(1.dp, JassiColors.CyanBorder),
                modifier = Modifier.fillMaxWidth()
            ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp)
            ) {
                OutlinedTextField(
                    value = inputText,
                    onValueChange = { inputText = it },
                    placeholder = {
                        Text(
                            text = "Ask anything in English, हिन्दी, नेपाली…",
                            color = JassiColors.TextMuted,
                            fontSize = 14.sp,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Send),
                    keyboardActions = KeyboardActions(
                        onSend = {
                            if (inputText.isNotBlank() && !snapshot.isThinking) {
                                viewModel.sendTextQuery(inputText)
                                inputText = ""
                            }
                        }
                    ),
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedBorderColor = JassiColors.CyanPrimary,
                        unfocusedBorderColor = JassiColors.CyanBorder,
                        focusedTextColor = JassiColors.TextPrimary,
                        unfocusedTextColor = JassiColors.TextPrimary,
                        cursorColor = JassiColors.CyanPrimary,
                        focusedContainerColor = JassiColors.SurfaceElevated,
                        unfocusedContainerColor = JassiColors.SurfaceElevated
                    ),
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.weight(1f)
                )

                Button(
                    onClick = {
                        if (inputText.isNotBlank() && !snapshot.isThinking) {
                            viewModel.sendTextQuery(inputText)
                            inputText = ""
                        }
                    },
                    enabled = inputText.isNotBlank() && !snapshot.isThinking,
                    colors = ButtonDefaults.buttonColors(
                        containerColor = JassiColors.CyanPrimary,
                        contentColor = JassiColors.ObsidianBg,
                        disabledContainerColor = JassiColors.SurfaceElevated,
                        disabledContentColor = JassiColors.TextMuted
                    ),
                    shape = RoundedCornerShape(14.dp),
                    contentPadding = PaddingValues(0.dp),
                    modifier = Modifier.size(50.dp)
                ) {
                    Icon(
                        imageVector = Icons.AutoMirrored.Rounded.Send,
                        contentDescription = "Send message"
                    )
                }
            }
        }
    }
    }

    if (showCreatorsDialog) {
        CreatorsSafetyDialog(onDismiss = { showCreatorsDialog = false })
    }

    snapshot.pendingConfirmation?.let { pending ->
        AlertDialog(
            onDismissRequest = { viewModel.cancelPendingVoiceAction() },
            containerColor = JassiColors.SurfaceCard,
            titleContentColor = JassiColors.CyanPrimary,
            textContentColor = JassiColors.TextPrimary,
            title = { Text(pending.label, fontWeight = FontWeight.SemiBold, fontSize = 16.sp) },
            text = {
                Text(
                    text = pending.prompt,
                    fontSize = 13.sp,
                    lineHeight = 19.sp
                )
            },
            confirmButton = {
                Button(
                    onClick = { viewModel.confirmPendingVoiceAction() },
                    colors = ButtonDefaults.buttonColors(
                        containerColor = JassiColors.CyanPrimary,
                        contentColor = JassiColors.ObsidianBg
                    )
                ) {
                    Text("Confirm", fontWeight = FontWeight.SemiBold)
                }
            },
            dismissButton = {
                TextButton(onClick = { viewModel.cancelPendingVoiceAction() }) {
                    Text("Cancel", color = JassiColors.TextMuted)
                }
            }
        )
    }
}

@Composable
private fun WorkspaceTabBar(
    selectedTab: WorkspaceTab,
    onSelectTab: (WorkspaceTab) -> Unit
) {
    Surface(
        color = JassiColors.SurfaceCard,
        shape = RoundedCornerShape(14.dp),
        border = BorderStroke(1.dp, JassiColors.CyanBorder),
        modifier = Modifier.fillMaxWidth()
    ) {
        LazyRow(
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            contentPadding = PaddingValues(horizontal = 8.dp, vertical = 8.dp)
        ) {
            items(WorkspaceTab.entries) { tab ->
                val isSelected = tab == selectedTab
                val tabIcon = when (tab) {
                    WorkspaceTab.CHAT -> Icons.Rounded.ChatBubble
                    WorkspaceTab.OFFLINE -> Icons.Rounded.WifiOff
                    WorkspaceTab.PRIVACY -> Icons.Rounded.Lock
                    WorkspaceTab.SYNC -> Icons.Rounded.CloudSync
                    WorkspaceTab.DEVICE -> Icons.Rounded.PhoneAndroid
                    WorkspaceTab.IMAGE -> Icons.Rounded.Image
                    WorkspaceTab.IMAGE_GEN -> Icons.Rounded.AutoAwesome
                    WorkspaceTab.CALCULATOR -> Icons.Rounded.Calculate
                    WorkspaceTab.WEB_SEARCH -> Icons.Rounded.Search
                    WorkspaceTab.NOTES -> Icons.Rounded.EditNote
                    WorkspaceTab.REMINDERS -> Icons.Rounded.Notifications
                    WorkspaceTab.SETTINGS -> Icons.Rounded.Settings
                    WorkspaceTab.MORE -> Icons.Rounded.Apps
                }
                Surface(
                    color = if (isSelected) JassiColors.CyanPrimary.copy(alpha = 0.2f) else JassiColors.SurfaceElevated,
                    shape = RoundedCornerShape(10.dp),
                    border = BorderStroke(
                        1.dp,
                        if (isSelected) JassiColors.CyanPrimary else JassiColors.CyanBorder
                    ),
                    modifier = Modifier.clickable { onSelectTab(tab) }
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp)
                    ) {
                        Icon(
                            imageVector = tabIcon,
                            contentDescription = null,
                            tint = if (isSelected) JassiColors.CyanBright else JassiColors.TextMuted,
                            modifier = Modifier.size(15.dp)
                        )
                        Text(
                            text = tab.label,
                            color = if (isSelected) JassiColors.CyanBright else JassiColors.TextPrimary,
                            fontSize = 12.sp,
                            fontWeight = if (isSelected) FontWeight.SemiBold else FontWeight.Medium,
                            maxLines = 1
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun MicStatusBanner(
    micState: MicState,
    isThinking: Boolean,
    isSpeaking: Boolean,
    isMicActive: Boolean,
    onStopListening: () -> Unit
) {
    val isLiveAnimated = isThinking || isSpeaking ||
        micState == MicState.LISTENING ||
        micState == MicState.WAKE_STANDBY ||
        micState == MicState.REQUESTING_PERMISSION

    val pulseTransition = rememberInfiniteTransition(label = "micBannerPulse")
    val pulseAlpha by pulseTransition.animateFloat(
        initialValue = 0.35f,
        targetValue = 1.0f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 700),
            repeatMode = RepeatMode.Reverse
        ),
        label = "pulseAlpha"
    )

    val (label, icon, borderColor, bgColor) = when {
        isThinking -> Quad(
            "Thinking · Asking Gemini AI…",
            Icons.Rounded.Mic,
            JassiColors.CyanPrimary,
            JassiColors.CyanPrimary.copy(alpha = 0.14f)
        )
        isSpeaking -> Quad(
            "Speaking Female Voice · Mic Paused",
            Icons.AutoMirrored.Rounded.VolumeUp,
            JassiColors.CyanBright,
            JassiColors.CyanPrimary.copy(alpha = 0.18f)
        )
        micState == MicState.OFF -> Quad(
            "Voice Chat Off · Tap START VOICE CHAT",
            Icons.Rounded.MicOff,
            JassiColors.CyanBorder,
            JassiColors.SurfaceElevated
        )
        micState == MicState.REQUESTING_PERMISSION -> Quad(
            "Requesting Microphone Permission…",
            Icons.Rounded.Mic,
            JassiColors.CyanPrimary,
            JassiColors.CyanPrimary.copy(alpha = 0.12f)
        )
        micState == MicState.WAKE_STANDBY -> Quad(
            "Wake Standby · Say \"Hey Jassi\"",
            Icons.Rounded.Hearing,
            JassiColors.CyanPrimary,
            JassiColors.CyanPrimary.copy(alpha = 0.12f)
        )
        micState == MicState.LISTENING -> Quad(
            "Listening · Two-Way Voice Chat Active",
            Icons.Rounded.Mic,
            JassiColors.CyanBright,
            JassiColors.CyanPrimary.copy(alpha = 0.18f)
        )
        else -> Quad(
            "Microphone Error · Text Mode Ready",
            Icons.Rounded.Warning,
            JassiColors.DangerRed,
            JassiColors.DangerBg
        )
    }

    Surface(
        color = bgColor,
        shape = RoundedCornerShape(12.dp),
        border = BorderStroke(1.dp, borderColor),
        modifier = Modifier.fillMaxWidth()
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp)
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.weight(1f)
            ) {
                Box(
                    modifier = Modifier
                        .size(8.dp)
                        .background(
                            color = when {
                                micState == MicState.ERROR -> JassiColors.DangerRed
                                isLiveAnimated -> JassiColors.CyanBright.copy(alpha = pulseAlpha)
                                else -> JassiColors.TextMuted.copy(alpha = 0.45f)
                            },
                            shape = CircleShape
                        )
                )
                Icon(
                    imageVector = icon,
                    contentDescription = null,
                    tint = if (micState == MicState.ERROR) JassiColors.DangerRed else JassiColors.CyanPrimary,
                    modifier = Modifier.size(18.dp)
                )
                Text(
                    text = label,
                    color = JassiColors.TextPrimary,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Medium,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }

            if (isMicActive) {
                TextButton(
                    onClick = onStopListening,
                    contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp),
                    modifier = Modifier.height(30.dp)
                ) {
                    Text(
                        text = "Stop",
                        color = JassiColors.DangerRed,
                        fontWeight = FontWeight.Bold,
                        fontSize = 12.sp
                    )
                }
            }
        }
    }
}

@Composable
private fun ErrorAlertBanner(
    message: String,
    onOpenSettings: () -> Unit,
    onDismiss: () -> Unit
) {
    Surface(
        color = JassiColors.DangerBg,
        shape = RoundedCornerShape(12.dp),
        border = BorderStroke(1.dp, JassiColors.DangerRed.copy(alpha = 0.55f)),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(modifier = Modifier.padding(12.dp)) {
            Row(
                verticalAlignment = Alignment.Top,
                horizontalArrangement = Arrangement.SpaceBetween,
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(
                    text = message,
                    color = Color(0xFFFECDD3),
                    fontSize = 12.sp,
                    lineHeight = 17.sp,
                    modifier = Modifier.weight(1f)
                )
                IconButton(
                    onClick = onDismiss,
                    modifier = Modifier.size(28.dp)
                ) {
                    Icon(
                        imageVector = Icons.Rounded.Close,
                        contentDescription = "Dismiss error",
                        tint = Color(0xFFFECDD3),
                        modifier = Modifier.size(16.dp)
                    )
                }
            }
            if (message.contains("permission", ignoreCase = true)) {
                TextButton(
                    onClick = onOpenSettings,
                    contentPadding = PaddingValues(0.dp)
                ) {
                    Text(
                        text = "Open App Settings",
                        color = JassiColors.CyanBright,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.SemiBold
                    )
                }
            }
        }
    }
}

@Composable
private fun LanguageBar(
    selected: JassiLanguage,
    onSelect: (JassiLanguage) -> Unit
) {
    Surface(
        color = JassiColors.ObsidianBg,
        shape = RoundedCornerShape(12.dp),
        border = BorderStroke(1.dp, JassiColors.CyanBorder),
        modifier = Modifier.fillMaxWidth()
    ) {
        Row(
            horizontalArrangement = Arrangement.spacedBy(4.dp),
            modifier = Modifier.padding(4.dp)
        ) {
            JassiLanguage.entries.forEach { lang ->
                val isSelected = lang == selected
                Box(
                    contentAlignment = Alignment.Center,
                    modifier = Modifier
                        .weight(1f)
                        .height(38.dp)
                        .background(
                            color = if (isSelected) JassiColors.CyanPrimary.copy(alpha = 0.2f) else Color.Transparent,
                            shape = RoundedCornerShape(8.dp)
                        )
                        .clickable { onSelect(lang) }
                ) {
                    Text(
                        text = lang.displayLabel,
                        color = if (isSelected) JassiColors.CyanBright else JassiColors.TextMuted,
                        fontSize = 12.sp,
                        fontWeight = if (isSelected) FontWeight.SemiBold else FontWeight.Normal,
                        maxLines = 1
                    )
                }
            }
        }
    }
}

@Composable
private fun ChatMessageCard(
    message: ChatMessage,
    isSpeaking: Boolean,
    onSpeak: () -> Unit,
    onStopSpeaking: () -> Unit
) {
    Column(
        horizontalAlignment = if (message.isFromUser) Alignment.End else Alignment.Start,
        modifier = Modifier.fillMaxWidth()
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Text(
                text = if (message.isFromUser) "Boss" else "JASSI AI",
                color = JassiColors.CyanPrimary,
                fontSize = 11.sp,
                fontWeight = FontWeight.SemiBold
            )
            Text(text = "·", color = JassiColors.TextMuted, fontSize = 11.sp)
            Text(text = message.timestamp, color = JassiColors.TextMuted, fontSize = 11.sp)

            if (!message.isFromUser && !message.isError) {
                Text(text = "·", color = JassiColors.TextMuted, fontSize = 11.sp)
                Text(
                    text = if (isSpeaking) "Stop" else "Listen",
                    color = JassiColors.CyanBright,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Medium,
                    modifier = Modifier.clickable {
                        if (isSpeaking) onStopSpeaking() else onSpeak()
                    }
                )
            }
        }

        Spacer(modifier = Modifier.height(4.dp))

        Surface(
            color = when {
                message.isFromUser -> JassiColors.CyanPrimary.copy(alpha = 0.14f)
                message.isError -> JassiColors.DangerBg
                else -> JassiColors.SurfaceElevated
            },
            shape = RoundedCornerShape(16.dp),
            border = BorderStroke(
                1.dp,
                when {
                    message.isFromUser -> JassiColors.CyanPrimary.copy(alpha = 0.40f)
                    message.isError -> JassiColors.DangerRed.copy(alpha = 0.50f)
                    else -> JassiColors.CyanBorder
                }
            ),
            modifier = Modifier.widthIn(max = 330.dp)
        ) {
            Text(
                text = message.text,
                color = if (message.isError) Color(0xFFFECDD3) else JassiColors.TextPrimary,
                fontSize = 14.sp,
                lineHeight = 20.sp,
                modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp)
            )
        }
    }
}

private data class Quad<A, B, C, D>(
    val first: A,
    val second: B,
    val third: C,
    val fourth: D
)
