package com.jassi.ai.device

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.AlarmClock
import android.provider.CalendarContract
import android.provider.Settings
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat

sealed interface DeviceActionResult {
    data class Success(val message: String) : DeviceActionResult
    data class Failure(val errorMessage: String) : DeviceActionResult
}

data class InstalledAppSummary(
    val label: String,
    val packageName: String
)

data class SupportedSettingOption(
    val label: String,
    val action: String
)

object DeviceIntegrationManager {
    private const val REMINDER_CHANNEL_ID = "jassi_device_reminders"

    val supportedSettings: List<SupportedSettingOption> = listOf(
        SupportedSettingOption("Wi-Fi Settings", Settings.ACTION_WIFI_SETTINGS),
        SupportedSettingOption("Bluetooth Settings", Settings.ACTION_BLUETOOTH_SETTINGS),
        SupportedSettingOption("Display Settings", Settings.ACTION_DISPLAY_SETTINGS),
        SupportedSettingOption("Sound & Volume", Settings.ACTION_SOUND_SETTINGS)
    )

    fun queryLaunchableApps(context: Context, limit: Int = 18): List<InstalledAppSummary> {
        val pm = context.packageManager
        val intent = Intent(Intent.ACTION_MAIN).apply {
            addCategory(Intent.CATEGORY_LAUNCHER)
        }
        val resolved = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            pm.queryIntentActivities(
                intent,
                PackageManager.ResolveInfoFlags.of(PackageManager.MATCH_DEFAULT_ONLY.toLong())
            )
        } else {
            @Suppress("DEPRECATION")
            pm.queryIntentActivities(intent, 0)
        }

        return resolved
            .asSequence()
            .filter { it.activityInfo.packageName != context.packageName }
            .map { info ->
                InstalledAppSummary(
                    label = info.loadLabel(pm).toString(),
                    packageName = info.activityInfo.packageName
                )
            }
            .distinctBy { it.packageName }
            .sortedBy { it.label.lowercase() }
            .take(limit)
            .toList()
    }

    fun openInstalledApp(context: Context, packageName: String): DeviceActionResult {
        val launchIntent = context.packageManager.getLaunchIntentForPackage(packageName)
            ?: return DeviceActionResult.Failure(
                "App ($packageName) could not be found or has no launcher activity."
            )
        launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        return try {
            context.startActivity(launchIntent)
            DeviceActionResult.Success("Opened $packageName.")
        } catch (ex: Exception) {
            DeviceActionResult.Failure("Could not open app: ${ex.localizedMessage ?: "unknown error"}")
        }
    }

    fun setAlarm(
        context: Context,
        hour: Int,
        minute: Int,
        label: String
    ): DeviceActionResult {
        val safeHour = hour.coerceIn(0, 23)
        val safeMinute = minute.coerceIn(0, 59)
        val intent = Intent(AlarmClock.ACTION_SET_ALARM).apply {
            putExtra(AlarmClock.EXTRA_HOUR, safeHour)
            putExtra(AlarmClock.EXTRA_MINUTES, safeMinute)
            putExtra(AlarmClock.EXTRA_MESSAGE, label.ifBlank { "JASSI Alarm" })
            // Keep Android alarm UI visible so user reviews and confirms clearly
            putExtra(AlarmClock.EXTRA_SKIP_UI, false)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        return if (intent.resolveActivity(context.packageManager) != null) {
            try {
                context.startActivity(intent)
                DeviceActionResult.Success(
                    String.format("Opened Clock app to confirm alarm for %02d:%02d.", safeHour, safeMinute)
                )
            } catch (ex: Exception) {
                DeviceActionResult.Failure("Unable to set alarm: ${ex.localizedMessage ?: "error"}")
            }
        } else {
            DeviceActionResult.Failure("No compatible Clock / Alarm app found on this device.")
        }
    }

    fun createCalendarReminder(
        context: Context,
        title: String,
        notes: String,
        beginMillis: Long = System.currentTimeMillis() + 60 * 60 * 1000L
    ): DeviceActionResult {
        val cleanTitle = title.trim()
        if (cleanTitle.isEmpty()) {
            return DeviceActionResult.Failure("Please enter a reminder or calendar title.")
        }
        val intent = Intent(Intent.ACTION_INSERT).apply {
            data = CalendarContract.Events.CONTENT_URI
            putExtra(CalendarContract.Events.TITLE, cleanTitle)
            if (notes.isNotBlank()) {
                putExtra(CalendarContract.Events.DESCRIPTION, notes.trim())
            }
            putExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME, beginMillis)
            putExtra(CalendarContract.EXTRA_EVENT_END_TIME, beginMillis + 30 * 60 * 1000L)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        return if (intent.resolveActivity(context.packageManager) != null) {
            try {
                context.startActivity(intent)
                DeviceActionResult.Success("Opened Calendar to save \"$cleanTitle\".")
            } catch (ex: Exception) {
                DeviceActionResult.Failure("Calendar launch failed: ${ex.localizedMessage ?: "error"}")
            }
        } else {
            DeviceActionResult.Failure("No Calendar app is installed to handle this reminder.")
        }
    }

    fun postReminderNotification(
        context: Context,
        title: String,
        body: String
    ): DeviceActionResult {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) {
                return DeviceActionResult.Failure(
                    "Notification permission is not granted. Please enable Notifications in App Settings."
                )
            }
        }

        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                REMINDER_CHANNEL_ID,
                "JASSI AI Reminders",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "User-confirmed device reminders from JASSI AI"
            }
            manager.createNotificationChannel(channel)
        }

        val notification = NotificationCompat.Builder(context, REMINDER_CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_popup_reminder)
            .setContentTitle(title.ifBlank { "JASSI AI Reminder" })
            .setContentText(body.ifBlank { "Scheduled reminder from JASSI AI" })
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .build()

        NotificationManagerCompat.from(context).notify(
            (System.currentTimeMillis() % Int.MAX_VALUE).toInt(),
            notification
        )
        return DeviceActionResult.Success("Reminder notification displayed.")
    }

    fun openSupportedSetting(context: Context, settingAction: String): DeviceActionResult {
        val intent = if (settingAction == Settings.ACTION_APPLICATION_DETAILS_SETTINGS) {
            Intent(settingAction, Uri.fromParts("package", context.packageName, null))
        } else {
            Intent(settingAction)
        }.apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }

        return if (intent.resolveActivity(context.packageManager) != null) {
            try {
                context.startActivity(intent)
                DeviceActionResult.Success("Opened requested Android settings screen.")
            } catch (ex: Exception) {
                DeviceActionResult.Failure("Unable to open setting: ${ex.localizedMessage ?: "error"}")
            }
        } else {
            DeviceActionResult.Failure("This Android settings panel is not supported on this device.")
        }
    }
}
