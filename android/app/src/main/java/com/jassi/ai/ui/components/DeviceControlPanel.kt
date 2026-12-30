package com.jassi.ai.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Alarm
import androidx.compose.material.icons.rounded.Apps
import androidx.compose.material.icons.rounded.CalendarToday
import androidx.compose.material.icons.rounded.NotificationsActive
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material.icons.rounded.Warning
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.jassi.ai.device.DeviceActionResult
import com.jassi.ai.device.DeviceIntegrationManager
import com.jassi.ai.ui.theme.JassiColors

private data class PendingDeviceAction(
    val title: String,
    val description: String,
    val execute: () -> DeviceActionResult
)

@Composable
fun DeviceControlPanel() {
    val context = LocalContext.current
    val launchableApps = remember { DeviceIntegrationManager.queryLaunchableApps(context) }

    var alarmHourText by remember { mutableStateOf("07") }
    var alarmMinuteText by remember { mutableStateOf("00") }
    var alarmLabel by remember { mutableStateOf("Morning Study with JASSI") }

    var calendarTitle by remember { mutableStateOf("") }
    var calendarNotes by remember { mutableStateOf("") }

    var pendingAction by remember { mutableStateOf<PendingDeviceAction?>(null) }
    var lastResult by remember { mutableStateOf<DeviceActionResult?>(null) }

    // Mandatory User Confirmation Dialog before executing sensitive/device intents
    pendingAction?.let { action ->
        AlertDialog(
            onDismissRequest = { pendingAction = null },
            containerColor = JassiColors.SurfaceCard,
            titleContentColor = JassiColors.CyanPrimary,
            textContentColor = JassiColors.TextPrimary,
            title = { Text(action.title, fontWeight = FontWeight.SemiBold) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(action.description, fontSize = 13.sp)
                    Text(
                        "JASSI AI never performs hidden device actions. Confirm to proceed.",
                        color = JassiColors.TextMuted,
                        fontSize = 11.sp
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        lastResult = action.execute()
                        pendingAction = null
                    },
                    colors = ButtonDefaults.buttonColors(
                        containerColor = JassiColors.CyanPrimary,
                        contentColor = JassiColors.ObsidianBg
                    )
                ) {
                    Text("Confirm", fontWeight = FontWeight.SemiBold)
                }
            },
            dismissButton = {
                TextButton(onClick = { pendingAction = null }) {
                    Text("Cancel", color = JassiColors.TextMuted)
                }
            }
        )
    }

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        lastResult?.let { result ->
            val isOk = result is DeviceActionResult.Success
            Surface(
                color = if (isOk) JassiColors.CyanPrimary.copy(alpha = 0.12f) else JassiColors.DangerBg,
                shape = RoundedCornerShape(12.dp),
                border = BorderStroke(1.dp, if (isOk) JassiColors.CyanPrimary else JassiColors.DangerRed),
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    modifier = Modifier.padding(12.dp)
                ) {
                    Icon(
                        imageVector = if (isOk) Icons.Rounded.NotificationsActive else Icons.Rounded.Warning,
                        contentDescription = null,
                        tint = if (isOk) JassiColors.CyanBright else JassiColors.DangerRed,
                        modifier = Modifier.size(18.dp)
                    )
                    Text(
                        text = when (result) {
                            is DeviceActionResult.Success -> result.message
                            is DeviceActionResult.Failure -> result.errorMessage
                        },
                        color = JassiColors.TextPrimary,
                        fontSize = 12.sp
                    )
                }
            }
        }

        // Alarm Section
        Surface(
            color = JassiColors.SurfaceCard,
            shape = RoundedCornerShape(18.dp),
            border = BorderStroke(1.dp, JassiColors.CyanBorder),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.padding(14.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Icon(Icons.Rounded.Alarm, contentDescription = null, tint = JassiColors.CyanPrimary, modifier = Modifier.size(18.dp))
                    Text("Set Device Alarm", color = JassiColors.CyanPrimary, fontWeight = FontWeight.SemiBold, fontSize = 15.sp)
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    OutlinedTextField(
                        value = alarmHourText,
                        onValueChange = { alarmHourText = it.filter { c -> c.isDigit() }.take(2) },
                        label = { Text("Hour (0-23)", fontSize = 11.sp) },
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = JassiColors.CyanPrimary,
                            unfocusedBorderColor = JassiColors.CyanBorder,
                            focusedTextColor = JassiColors.TextPrimary,
                            unfocusedTextColor = JassiColors.TextPrimary
                        ),
                        modifier = Modifier.weight(1f)
                    )
                    OutlinedTextField(
                        value = alarmMinuteText,
                        onValueChange = { alarmMinuteText = it.filter { c -> c.isDigit() }.take(2) },
                        label = { Text("Minute (0-59)", fontSize = 11.sp) },
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = JassiColors.CyanPrimary,
                            unfocusedBorderColor = JassiColors.CyanBorder,
                            focusedTextColor = JassiColors.TextPrimary,
                            unfocusedTextColor = JassiColors.TextPrimary
                        ),
                        modifier = Modifier.weight(1f)
                    )
                }
                OutlinedTextField(
                    value = alarmLabel,
                    onValueChange = { alarmLabel = it },
                    placeholder = { Text("Alarm label…", color = JassiColors.TextMuted) },
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedBorderColor = JassiColors.CyanPrimary,
                        unfocusedBorderColor = JassiColors.CyanBorder,
                        focusedTextColor = JassiColors.TextPrimary,
                        unfocusedTextColor = JassiColors.TextPrimary
                    ),
                    modifier = Modifier.fillMaxWidth()
                )
                Button(
                    onClick = {
                        val h = alarmHourText.toIntOrNull() ?: 7
                        val m = alarmMinuteText.toIntOrNull() ?: 0
                        pendingAction = PendingDeviceAction(
                            title = "Confirm Alarm",
                            description = String.format(
                                "Open your Clock app to set an alarm for %02d:%02d (%s)?",
                                h.coerceIn(0, 23),
                                m.coerceIn(0, 59),
                                alarmLabel.ifBlank { "JASSI Alarm" }
                            ),
                            execute = { DeviceIntegrationManager.setAlarm(context, h, m, alarmLabel) }
                        )
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = JassiColors.CyanPrimary, contentColor = JassiColors.ObsidianBg),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text("Review & Set Alarm", fontWeight = FontWeight.SemiBold)
                }
            }
        }

        // Calendar Reminder & Notification Section
        Surface(
            color = JassiColors.SurfaceCard,
            shape = RoundedCornerShape(18.dp),
            border = BorderStroke(1.dp, JassiColors.CyanBorder),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.padding(14.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Icon(Icons.Rounded.CalendarToday, contentDescription = null, tint = JassiColors.CyanPrimary, modifier = Modifier.size(18.dp))
                    Text("Calendar & Notification Reminder", color = JassiColors.CyanPrimary, fontWeight = FontWeight.SemiBold, fontSize = 15.sp)
                }
                OutlinedTextField(
                    value = calendarTitle,
                    onValueChange = { calendarTitle = it },
                    placeholder = { Text("Event or reminder title…", color = JassiColors.TextMuted) },
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedBorderColor = JassiColors.CyanPrimary,
                        unfocusedBorderColor = JassiColors.CyanBorder,
                        focusedTextColor = JassiColors.TextPrimary,
                        unfocusedTextColor = JassiColors.TextPrimary
                    ),
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = calendarNotes,
                    onValueChange = { calendarNotes = it },
                    placeholder = { Text("Optional notes…", color = JassiColors.TextMuted) },
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedBorderColor = JassiColors.CyanPrimary,
                        unfocusedBorderColor = JassiColors.CyanBorder,
                        focusedTextColor = JassiColors.TextPrimary,
                        unfocusedTextColor = JassiColors.TextPrimary
                    ),
                    modifier = Modifier.fillMaxWidth()
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    Button(
                        onClick = {
                            pendingAction = PendingDeviceAction(
                                title = "Add to Calendar",
                                description = "Open Android Calendar to save \"${calendarTitle.trim()}\"?",
                                execute = { DeviceIntegrationManager.createCalendarReminder(context, calendarTitle, calendarNotes) }
                            )
                        },
                        enabled = calendarTitle.isNotBlank(),
                        colors = ButtonDefaults.buttonColors(containerColor = JassiColors.CyanPrimary, contentColor = JassiColors.ObsidianBg),
                        modifier = Modifier.weight(1f)
                    ) {
                        Text("Calendar", fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                    }
                    OutlinedButton(
                        onClick = {
                            pendingAction = PendingDeviceAction(
                                title = "Display Notification",
                                description = "Post local reminder notification for \"${calendarTitle.trim()}\"?",
                                execute = { DeviceIntegrationManager.postReminderNotification(context, calendarTitle, calendarNotes) }
                            )
                        },
                        enabled = calendarTitle.isNotBlank(),
                        border = BorderStroke(1.dp, JassiColors.CyanBorder),
                        modifier = Modifier.weight(1f)
                    ) {
                        Text("Notify Now", color = JassiColors.CyanBright, fontSize = 12.sp)
                    }
                }
            }
        }

        // Installed Apps Launcher
        Surface(
            color = JassiColors.SurfaceCard,
            shape = RoundedCornerShape(18.dp),
            border = BorderStroke(1.dp, JassiColors.CyanBorder),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.padding(14.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Icon(Icons.Rounded.Apps, contentDescription = null, tint = JassiColors.CyanPrimary, modifier = Modifier.size(18.dp))
                    Text("Installed Apps (${launchableApps.size})", color = JassiColors.CyanPrimary, fontWeight = FontWeight.SemiBold, fontSize = 15.sp)
                }
                if (launchableApps.isEmpty()) {
                    Text(
                        "No third-party launcher apps visible yet.",
                        color = JassiColors.TextMuted,
                        fontSize = 12.sp
                    )
                } else {
                    launchableApps.chunked(2).forEach { rowApps ->
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                            rowApps.forEach { app ->
                                OutlinedButton(
                                    onClick = {
                                        pendingAction = PendingDeviceAction(
                                            title = "Open ${app.label}",
                                            description = "Launch ${app.label} (${app.packageName})?",
                                            execute = { DeviceIntegrationManager.openInstalledApp(context, app.packageName) }
                                        )
                                    },
                                    border = BorderStroke(1.dp, JassiColors.CyanBorder),
                                    modifier = Modifier.weight(1f)
                                ) {
                                    Text(
                                        text = app.label,
                                        color = JassiColors.TextPrimary,
                                        fontSize = 12.sp,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }
                            }
                            if (rowApps.size == 1) {
                                Spacer(modifier = Modifier.weight(1f))
                            }
                        }
                    }
                }
            }
        }

        // Supported Device Settings
        Surface(
            color = JassiColors.SurfaceCard,
            shape = RoundedCornerShape(18.dp),
            border = BorderStroke(1.dp, JassiColors.CyanBorder),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.padding(14.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Icon(Icons.Rounded.Settings, contentDescription = null, tint = JassiColors.CyanPrimary, modifier = Modifier.size(18.dp))
                    Text("Supported Device Settings", color = JassiColors.CyanPrimary, fontWeight = FontWeight.SemiBold, fontSize = 15.sp)
                }
                DeviceIntegrationManager.supportedSettings.chunked(2).forEach { pair ->
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                        pair.forEach { opt ->
                            OutlinedButton(
                                onClick = {
                                    pendingAction = PendingDeviceAction(
                                        title = "Open ${opt.label}",
                                        description = "Open Android ${opt.label} screen?",
                                        execute = { DeviceIntegrationManager.openSupportedSetting(context, opt.action) }
                                    )
                                },
                                border = BorderStroke(1.dp, JassiColors.CyanBorder),
                                modifier = Modifier.weight(1f)
                            ) {
                                Text(
                                    text = opt.label,
                                    color = JassiColors.CyanBright,
                                    fontSize = 11.sp,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}
