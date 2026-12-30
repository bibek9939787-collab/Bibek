package com.jassi.ai

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.fragment.app.FragmentActivity
import androidx.compose.runtime.getValue
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.jassi.ai.ui.JassiScreen
import com.jassi.ai.ui.JassiViewModel
import com.jassi.ai.ui.theme.JassiTheme

class MainActivity : FragmentActivity() {

    private val viewModel: JassiViewModel by viewModels()
    private var pendingVoiceAction: PendingVoiceAction = PendingVoiceAction.NONE

    private enum class PendingVoiceAction {
        NONE,
        DIRECT_LISTENING,
        WAKE_MODE
    }

    private val permissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { results ->
        val micGranted = results[Manifest.permission.RECORD_AUDIO] == true ||
            hasRecordAudioPermission()

        if (micGranted) {
            when (pendingVoiceAction) {
                PendingVoiceAction.DIRECT_LISTENING -> viewModel.startDirectListening()
                PendingVoiceAction.WAKE_MODE -> viewModel.toggleWakeMode()
                PendingVoiceAction.NONE -> Unit
            }
        } else {
            viewModel.setPermissionDeniedError(
                "Microphone permission was denied. Enable Microphone access in App Settings to use voice commands."
            )
        }
        pendingVoiceAction = PendingVoiceAction.NONE
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()

        setContent {
            JassiTheme {
                val snapshot by viewModel.uiState.collectAsStateWithLifecycle()
                JassiScreen(
                    snapshot = snapshot,
                    viewModel = viewModel,
                    onRequestDirectListening = {
                        requestPermissionsAndRun(PendingVoiceAction.DIRECT_LISTENING)
                    },
                    onRequestWakeModeToggle = {
                        if (snapshot.wakeModeEnabled) {
                            viewModel.stopListeningImmediately()
                        } else {
                            requestPermissionsAndRun(PendingVoiceAction.WAKE_MODE)
                        }
                    },
                    onOpenAppSettings = { openAppSettings() }
                )
            }
        }
    }

    private fun requestPermissionsAndRun(action: PendingVoiceAction) {
        val requiredPermissions = buildList {
            if (!hasRecordAudioPermission()) {
                add(Manifest.permission.RECORD_AUDIO)
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
                !hasPostNotificationsPermission()
            ) {
                add(Manifest.permission.POST_NOTIFICATIONS)
            }
        }

        if (requiredPermissions.isEmpty()) {
            when (action) {
                PendingVoiceAction.DIRECT_LISTENING -> viewModel.startDirectListening()
                PendingVoiceAction.WAKE_MODE -> viewModel.toggleWakeMode()
                PendingVoiceAction.NONE -> Unit
            }
        } else {
            pendingVoiceAction = action
            permissionLauncher.launch(requiredPermissions.toTypedArray())
        }
    }

    private fun hasRecordAudioPermission(): Boolean {
        return ContextCompat.checkSelfPermission(
            this,
            Manifest.permission.RECORD_AUDIO
        ) == PackageManager.PERMISSION_GRANTED
    }

    private fun hasPostNotificationsPermission(): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
        } else {
            true
        }
    }

    private fun openAppSettings() {
        val intent = Intent(
            Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
            Uri.fromParts("package", packageName, null)
        )
        startActivity(intent)
    }
}
