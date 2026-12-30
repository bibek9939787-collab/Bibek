package com.jassi.ai.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.jassi.ai.model.JassiConstants
import com.jassi.ai.ui.theme.JassiColors

@Composable
fun CreatorsSafetyDialog(
    onDismiss: () -> Unit
) {
    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = JassiColors.SurfaceCard,
        titleContentColor = JassiColors.TextPrimary,
        textContentColor = JassiColors.TextMuted,
        title = {
            Text(
                text = "About JASSI AI",
                fontWeight = FontWeight.SemiBold,
                fontSize = 18.sp
            )
        },
        text = {
            Column(
                verticalArrangement = Arrangement.spacedBy(12.dp),
                modifier = Modifier.verticalScroll(rememberScrollState())
            ) {
                Text(
                    text = "Creator",
                    color = JassiColors.CyanPrimary,
                    fontWeight = FontWeight.SemiBold,
                    fontSize = 14.sp
                )
                Surface(
                    color = JassiColors.ObsidianBg,
                    shape = RoundedCornerShape(12.dp),
                    border = BorderStroke(1.dp, JassiColors.CyanBorder),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(
                        text = JassiConstants.CREATOR_CREDIT,
                        color = JassiColors.CyanBright,
                        fontSize = 14.sp,
                        fontWeight = FontWeight.SemiBold,
                        modifier = Modifier.padding(12.dp)
                    )
                }

                Spacer(modifier = Modifier.height(4.dp))

                Text(
                    text = "Privacy & Background Microphone Safety",
                    color = JassiColors.CyanPrimary,
                    fontWeight = FontWeight.SemiBold,
                    fontSize = 14.sp
                )
                Text(
                    text = "• Zero secret recording: microphone activates only after explicit user action.\n" +
                        "• Persistent foreground notification shows live mic status even on the lock screen.\n" +
                        "• STOP VOICE CHAT releases SpeechRecognizer, WakeLock, and foreground service immediately.\n" +
                        "• Firebase AI Logic + App Check keep Gemini credentials out of app source code.",
                    color = JassiColors.TextPrimary,
                    fontSize = 13.sp,
                    lineHeight = 19.sp
                )
            }
        },
        confirmButton = {
            Button(
                onClick = onDismiss,
                colors = ButtonDefaults.buttonColors(
                    containerColor = JassiColors.CyanPrimary,
                    contentColor = JassiColors.ObsidianBg
                )
            ) {
                Text("Close", fontWeight = FontWeight.SemiBold)
            }
        }
    )
}
