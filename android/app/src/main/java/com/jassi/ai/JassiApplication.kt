package com.jassi.ai

import android.app.Application
import android.app.NotificationChannel
import android.app.NotificationManager
import android.os.Build
import com.google.firebase.Firebase
import com.google.firebase.FirebaseApp
import com.google.firebase.appcheck.appCheck
import com.google.firebase.appcheck.debug.DebugAppCheckProviderFactory
import com.google.firebase.appcheck.playintegrity.PlayIntegrityAppCheckProviderFactory
import com.google.firebase.initialize
import com.jassi.ai.service.JassiVoiceService

class JassiApplication : Application() {

    override fun onCreate() {
        super.onCreate()
        createVoiceNotificationChannel()
        initializeFirebaseSafely()
    }

    private fun createVoiceNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                JassiVoiceService.CHANNEL_ID,
                getString(R.string.voice_channel_name),
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = getString(R.string.voice_channel_description)
                setShowBadge(false)
            }
            val manager = getSystemService(NotificationManager::class.java)
            manager?.createNotificationChannel(channel)
        }
    }

    private fun initializeFirebaseSafely() {
        try {
            if (FirebaseApp.getApps(this).isEmpty()) {
                Firebase.initialize(this)
            }
            if (FirebaseApp.getApps(this).isNotEmpty()) {
                val providerFactory = if (BuildConfig.DEBUG) {
                    DebugAppCheckProviderFactory.getInstance()
                } else {
                    PlayIntegrityAppCheckProviderFactory.getInstance()
                }
                Firebase.appCheck.installAppCheckProviderFactory(providerFactory)
            }
        } catch (_: Exception) {
            // Handled cleanly in JassiGeminiRepository when google-services.json is not yet added
        }
    }
}
