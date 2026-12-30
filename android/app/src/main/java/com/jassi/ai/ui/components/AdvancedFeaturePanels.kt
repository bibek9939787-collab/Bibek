package com.jassi.ai.ui.components

import android.content.ContentValues
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.os.Build
import android.provider.MediaStore
import android.util.Base64
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.clickable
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
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.CloudSync
import androidx.compose.material.icons.rounded.Download
import androidx.compose.material.icons.rounded.Fingerprint
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.Wifi
import androidx.compose.material.icons.rounded.WifiOff
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.fragment.app.FragmentActivity
import com.jassi.ai.ai.OfflineAssistantEngine
import com.jassi.ai.model.JassiLanguage
import com.jassi.ai.model.PersonalityStyle
import com.jassi.ai.model.WorkspaceTab
import com.jassi.ai.security.JassiSecurityManager
import com.jassi.ai.ui.theme.JassiColors
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

private data class FeatureCardSpec(
    val title: String,
    val subtitle: String,
    val tab: WorkspaceTab
)

private val NINE_CORE_CARDS = listOf(
    FeatureCardSpec("1. Voice AI", "Hi/Ne/En loop", WorkspaceTab.CHAT),
    FeatureCardSpec("2. Real-Time Web", "Search & weather", WorkspaceTab.WEB_SEARCH),
    FeatureCardSpec("3. Phone Control", "Apps & alarms", WorkspaceTab.DEVICE),
    FeatureCardSpec("4. Reminders", "Edit & study", WorkspaceTab.REMINDERS),
    FeatureCardSpec("5. AI Personality", "Style & lang", WorkspaceTab.SETTINGS),
    FeatureCardSpec("6. Offline AI", "Calc & notes", WorkspaceTab.OFFLINE),
    FeatureCardSpec("7. Docs & OCR", "Photos & PDF", WorkspaceTab.IMAGE),
    FeatureCardSpec("8. Code & Calc", "Math & notes", WorkspaceTab.CALCULATOR),
    FeatureCardSpec("9. Image Gen", "Art + Save", WorkspaceTab.IMAGE_GEN)
)

@Composable
fun NineFeatureCardsGrid(
    activeTab: WorkspaceTab,
    onSelectTab: (WorkspaceTab) -> Unit
) {
    Column(verticalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth()) {
        NINE_CORE_CARDS.chunked(3).forEach { rowCards ->
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth()) {
                rowCards.forEach { card ->
                    val selected = activeTab == card.tab
                    Surface(
                        color = if (selected) JassiColors.CyanPrimary.copy(alpha = 0.2f) else JassiColors.SurfaceCard,
                        shape = RoundedCornerShape(10.dp),
                        border = BorderStroke(1.dp, if (selected) JassiColors.CyanPrimary else JassiColors.CyanBorder),
                        modifier = Modifier
                            .weight(1f)
                            .clickable { onSelectTab(card.tab) }
                    ) {
                        Column(modifier = Modifier.padding(horizontal = 8.dp, vertical = 7.dp)) {
                            Text(
                                text = card.title,
                                color = if (selected) JassiColors.CyanBright else JassiColors.TextPrimary,
                                fontSize = 11.sp,
                                fontWeight = FontWeight.SemiBold,
                                maxLines = 1
                            )
                            Text(
                                text = card.subtitle,
                                color = JassiColors.TextMuted,
                                fontSize = 9.sp,
                                maxLines = 1
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun AiImageGeneratorPanel() {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var prompt by remember { mutableStateOf("") }
    var serverBaseUrl by remember { mutableStateOf("http://10.0.2.2:3000") }
    var isLoading by remember { mutableStateOf(false) }
    var errorMsg by remember { mutableStateOf<String?>(null) }
    var generatedBitmap by remember { mutableStateOf<Bitmap?>(null) }
    var providerInfo by remember { mutableStateOf<String?>(null) }
    var saveStatus by remember { mutableStateOf<String?>(null) }

    Surface(
        color = JassiColors.SurfaceCard,
        shape = RoundedCornerShape(18.dp),
        border = BorderStroke(1.dp, JassiColors.CyanBorder),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.padding(14.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Icon(Icons.Rounded.AutoAwesome, contentDescription = null, tint = JassiColors.CyanPrimary, modifier = Modifier.size(18.dp))
                Text("AI Image Generator", color = JassiColors.CyanPrimary, fontWeight = FontWeight.SemiBold, fontSize = 16.sp)
            }
            Text(
                "Generates real AI images through your JASSI server (/api/image-generate) and saves to device gallery.",
                color = JassiColors.TextMuted,
                fontSize = 11.sp
            )
            OutlinedTextField(
                value = serverBaseUrl,
                onValueChange = { serverBaseUrl = it },
                label = { Text("JASSI Server URL", fontSize = 11.sp) },
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = JassiColors.CyanPrimary,
                    unfocusedBorderColor = JassiColors.CyanBorder,
                    focusedTextColor = JassiColors.TextPrimary,
                    unfocusedTextColor = JassiColors.TextPrimary
                ),
                modifier = Modifier.fillMaxWidth()
            )
            OutlinedTextField(
                value = prompt,
                onValueChange = { prompt = it },
                placeholder = { Text("Describe the image to generate…", color = JassiColors.TextMuted) },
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
                    val clean = prompt.trim()
                    if (clean.isEmpty() || isLoading) return@Button
                    isLoading = true
                    errorMsg = null
                    saveStatus = null
                    scope.launch {
                        val outcome = withContext(Dispatchers.IO) {
                            try {
                                val endpoint = serverBaseUrl.trimEnd('/') + "/api/image-generate"
                                val conn = (URL(endpoint).openConnection() as HttpURLConnection).apply {
                                    requestMethod = "POST"
                                    setRequestProperty("Content-Type", "application/json")
                                    connectTimeout = 15000
                                    readTimeout = 30000
                                    doOutput = true
                                }
                                val payload = JSONObject().put("prompt", clean).put("aspectRatio", "1:1").toString()
                                conn.outputStream.use { it.write(payload.toByteArray()) }
                                val code = conn.responseCode
                                val bodyText = (if (code in 200..299) conn.inputStream else conn.errorStream)
                                    ?.bufferedReader()?.readText().orEmpty()
                                val json = JSONObject(bodyText)
                                if (code !in 200..299) {
                                    throw IllegalStateException(json.optString("error", "HTTP $code"))
                                }
                                val dataUrl = json.getString("dataUrl")
                                val base64Part = dataUrl.substringAfter("base64,", "")
                                val bytes = Base64.decode(base64Part, Base64.DEFAULT)
                                val bmp = BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
                                    ?: throw IllegalStateException("Decoded image was empty")
                                Result.success(bmp to json.optString("provider", "Server AI"))
                            } catch (ex: Exception) {
                                Result.failure<Pair<Bitmap, String>>(ex)
                            }
                        }
                        outcome.onSuccess { (bmp, provider) ->
                            generatedBitmap = bmp
                            providerInfo = provider
                        }.onFailure { err ->
                            errorMsg = err.localizedMessage ?: "Unable to generate image"
                        }
                        isLoading = false
                    }
                },
                enabled = prompt.isNotBlank() && !isLoading,
                colors = ButtonDefaults.buttonColors(containerColor = JassiColors.CyanPrimary, contentColor = JassiColors.ObsidianBg),
                modifier = Modifier.fillMaxWidth()
            ) {
                if (isLoading) {
                    CircularProgressIndicator(color = JassiColors.ObsidianBg, modifier = Modifier.size(18.dp))
                } else {
                    Text("Generate Image", fontWeight = FontWeight.SemiBold)
                }
            }

            errorMsg?.let { Text(it, color = JassiColors.DangerRed, fontSize = 12.sp) }

            generatedBitmap?.let { bmp ->
                Image(
                    bitmap = bmp.asImageBitmap(),
                    contentDescription = "Generated image",
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(210.dp)
                )
                providerInfo?.let {
                    Text("Generated by $it", color = JassiColors.TextMuted, fontSize = 11.sp)
                }
                OutlinedButton(
                    onClick = {
                        try {
                            val values = ContentValues().apply {
                                put(MediaStore.Images.Media.DISPLAY_NAME, "jassi_ai_${System.currentTimeMillis()}.jpg")
                                put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg")
                                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                                    put(MediaStore.Images.Media.RELATIVE_PATH, "Pictures/JassiAI")
                                }
                            }
                            val uri = context.contentResolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values)
                            if (uri != null) {
                                context.contentResolver.openOutputStream(uri)?.use { out ->
                                    bmp.compress(Bitmap.CompressFormat.JPEG, 95, out)
                                }
                                saveStatus = "Saved image to Pictures/JassiAI."
                            } else {
                                saveStatus = "Unable to allocate gallery storage URI."
                            }
                        } catch (ex: Exception) {
                            saveStatus = "Save failed: ${ex.localizedMessage ?: "error"}"
                        }
                    },
                    border = BorderStroke(1.dp, JassiColors.CyanBorder),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Icon(Icons.Rounded.Download, contentDescription = null, tint = JassiColors.CyanPrimary, modifier = Modifier.size(16.dp))
                    Spacer(modifier = Modifier.width(6.dp))
                    Text("Save Image to Gallery", color = JassiColors.CyanBright, fontSize = 12.sp)
                }
            }

            saveStatus?.let { Text(it, color = JassiColors.CyanBright, fontSize = 12.sp) }
        }
    }
}

@Composable
fun OfflineModePanel(
    language: JassiLanguage,
    onSpeakOfflineReply: (String, JassiLanguage) -> Unit
) {
    val context = LocalContext.current
    val systemOnline = remember { OfflineAssistantEngine.isNetworkOnline(context) }
    var forceOfflineTest by remember { mutableStateOf(!systemOnline) }
    var query by remember { mutableStateOf("") }
    var output by remember { mutableStateOf<String?>(null) }

    val effectiveOffline = !systemOnline || forceOfflineTest

    Surface(
        color = JassiColors.SurfaceCard,
        shape = RoundedCornerShape(18.dp),
        border = BorderStroke(1.dp, JassiColors.CyanBorder),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.padding(14.dp)) {
            Row(
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Icon(
                        imageVector = if (effectiveOffline) Icons.Rounded.WifiOff else Icons.Rounded.Wifi,
                        contentDescription = null,
                        tint = if (effectiveOffline) JassiColors.AmberWarn else JassiColors.CyanPrimary,
                        modifier = Modifier.size(18.dp)
                    )
                    Text(
                        text = if (effectiveOffline) "OFFLINE AI MODE" else "ONLINE",
                        color = if (effectiveOffline) JassiColors.AmberWarn else JassiColors.CyanBright,
                        fontWeight = FontWeight.SemiBold,
                        fontSize = 15.sp
                    )
                }
                OutlinedButton(
                    onClick = { forceOfflineTest = !forceOfflineTest },
                    border = BorderStroke(1.dp, JassiColors.CyanBorder)
                ) {
                    Text(
                        text = if (forceOfflineTest) "Exit Offline Test" else "Test Offline",
                        color = JassiColors.CyanPrimary,
                        fontSize = 11.sp
                    )
                }
            }

            OutlinedTextField(
                value = query,
                onValueChange = { query = it },
                placeholder = { Text("Ask offline math (25*14), time, or creator…", color = JassiColors.TextMuted) },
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
                    val res = OfflineAssistantEngine.respondOffline(query, language)
                    output = res.text
                    onSpeakOfflineReply(res.text, res.detectedLanguage)
                },
                enabled = query.isNotBlank(),
                colors = ButtonDefaults.buttonColors(containerColor = JassiColors.CyanPrimary, contentColor = JassiColors.ObsidianBg),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text("Run Local Offline Engine", fontWeight = FontWeight.SemiBold)
            }

            output?.let { text ->
                Surface(
                    color = JassiColors.SurfaceElevated,
                    shape = RoundedCornerShape(12.dp),
                    border = BorderStroke(1.dp, JassiColors.CyanBorder),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(text, color = JassiColors.TextPrimary, fontSize = 13.sp, modifier = Modifier.padding(12.dp))
                }
            }
        }
    }
}

@Composable
fun PrivacySecurityPanel() {
    val context = LocalContext.current
    val activity = context as? FragmentActivity
    var pinEnabled by remember { mutableStateOf(JassiSecurityManager.isPinEnabled(context)) }
    var bioEnabled by remember { mutableStateOf(JassiSecurityManager.isBiometricEnabled(context)) }
    var lockNotes by remember { mutableStateOf(JassiSecurityManager.isLockNotesEnabled(context)) }
    val bioAvailable = remember { JassiSecurityManager.canUseBiometric(context) }

    var newPin by remember { mutableStateOf("") }
    var verifyPinInput by remember { mutableStateOf("") }
    var statusText by remember { mutableStateOf<String?>(null) }

    Surface(
        color = JassiColors.SurfaceCard,
        shape = RoundedCornerShape(18.dp),
        border = BorderStroke(1.dp, JassiColors.CyanBorder),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.padding(14.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Icon(Icons.Rounded.Lock, contentDescription = null, tint = JassiColors.CyanPrimary, modifier = Modifier.size(18.dp))
                Text("Privacy & Security Vault", color = JassiColors.CyanPrimary, fontWeight = FontWeight.SemiBold, fontSize = 15.sp)
            }

            OutlinedTextField(
                value = newPin,
                onValueChange = { newPin = it.filter { c -> c.isDigit() }.take(8) },
                placeholder = { Text("Set 4–8 digit PIN…", color = JassiColors.TextMuted) },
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
                        if (JassiSecurityManager.setPin(context, newPin)) {
                            pinEnabled = true
                            newPin = ""
                            statusText = "PIN stored with AES-256 EncryptedSharedPreferences."
                        } else {
                            statusText = "PIN must be 4–8 numeric digits."
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = JassiColors.CyanPrimary, contentColor = JassiColors.ObsidianBg),
                    modifier = Modifier.weight(1f)
                ) {
                    Text("Save PIN", fontWeight = FontWeight.SemiBold, fontSize = 12.sp)
                }

                if (pinEnabled) {
                    OutlinedButton(
                        onClick = {
                            JassiSecurityManager.disablePinAndClear(context)
                            pinEnabled = false
                            bioEnabled = false
                            statusText = "PIN lock disabled."
                        },
                        border = BorderStroke(1.dp, JassiColors.DangerRed),
                        modifier = Modifier.weight(1f)
                    ) {
                        Text("Disable PIN", color = JassiColors.DangerRed, fontSize = 12.sp)
                    }
                }
            }

            if (pinEnabled) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    OutlinedTextField(
                        value = verifyPinInput,
                        onValueChange = { verifyPinInput = it.filter { c -> c.isDigit() }.take(8) },
                        placeholder = { Text("Test PIN…", color = JassiColors.TextMuted) },
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = JassiColors.CyanPrimary,
                            unfocusedBorderColor = JassiColors.CyanBorder,
                            focusedTextColor = JassiColors.TextPrimary,
                            unfocusedTextColor = JassiColors.TextPrimary
                        ),
                        modifier = Modifier.weight(1f)
                    )
                    OutlinedButton(
                        onClick = {
                            statusText = if (JassiSecurityManager.verifyPin(context, verifyPinInput)) {
                                "PIN verified successfully."
                            } else {
                                "Incorrect PIN."
                            }
                            verifyPinInput = ""
                        },
                        border = BorderStroke(1.dp, JassiColors.CyanBorder)
                    ) {
                        Text("Verify", color = JassiColors.CyanBright, fontSize = 12.sp)
                    }
                }
            }

            Row(
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text("Protect Saved Notes", color = JassiColors.TextPrimary, fontSize = 13.sp)
                    Text("Encrypts notes inside EncryptedSharedPreferences", color = JassiColors.TextMuted, fontSize = 11.sp)
                }
                Switch(
                    checked = lockNotes,
                    onCheckedChange = {
                        lockNotes = it
                        JassiSecurityManager.setLockNotesEnabled(context, it)
                    },
                    colors = SwitchDefaults.colors(checkedThumbColor = JassiColors.ObsidianBg, checkedTrackColor = JassiColors.CyanPrimary)
                )
            }

            Row(
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.weight(1f)) {
                    Icon(Icons.Rounded.Fingerprint, contentDescription = null, tint = JassiColors.CyanPrimary, modifier = Modifier.size(18.dp))
                    Column {
                        Text("Android Biometric Unlock", color = JassiColors.TextPrimary, fontSize = 13.sp)
                        Text(if (bioAvailable) "Hardware fingerprint/face available" else "Not enrolled on this device", color = JassiColors.TextMuted, fontSize = 11.sp)
                    }
                }
                Switch(
                    checked = bioEnabled,
                    enabled = pinEnabled && bioAvailable,
                    onCheckedChange = {
                        bioEnabled = it
                        JassiSecurityManager.setBiometricEnabled(context, it)
                    },
                    colors = SwitchDefaults.colors(checkedThumbColor = JassiColors.ObsidianBg, checkedTrackColor = JassiColors.CyanPrimary)
                )
            }

            if (pinEnabled && bioEnabled && bioAvailable && activity != null) {
                OutlinedButton(
                    onClick = {
                        JassiSecurityManager.promptBiometricUnlock(
                            activity = activity,
                            onSuccess = { statusText = "Biometric verification succeeded." },
                            onError = { msg -> statusText = "Biometric prompt: $msg" }
                        )
                    },
                    border = BorderStroke(1.dp, JassiColors.CyanBorder),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text("Test Biometric Prompt", color = JassiColors.CyanBright, fontSize = 12.sp)
                }
            }

            statusText?.let { msg ->
                Text(msg, color = JassiColors.CyanBright, fontSize = 12.sp)
            }
        }
    }
}

@Composable
fun MultiDeviceSyncPanel() {
    var syncEnabled by remember { mutableStateOf(false) }

    Surface(
        color = JassiColors.SurfaceCard,
        shape = RoundedCornerShape(18.dp),
        border = BorderStroke(1.dp, JassiColors.CyanBorder),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.padding(14.dp)) {
            Row(
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Icon(Icons.Rounded.CloudSync, contentDescription = null, tint = JassiColors.CyanPrimary, modifier = Modifier.size(18.dp))
                    Text("Multi-Device Synchronization", color = JassiColors.CyanPrimary, fontWeight = FontWeight.SemiBold, fontSize = 15.sp)
                }
                Switch(
                    checked = syncEnabled,
                    onCheckedChange = { syncEnabled = it },
                    colors = SwitchDefaults.colors(checkedThumbColor = JassiColors.ObsidianBg, checkedTrackColor = JassiColors.CyanPrimary)
                )
            }

            Text(
                text = "Firebase Auth & Firestore Cloud Sync requires configuring your own Firebase project (google-services.json + Firestore rules). " +
                    "Use SyncConflictManager in local snapshot mode for cross-device merge & conflict resolution without cloud credentials.",
                color = JassiColors.TextMuted,
                fontSize = 12.sp,
                lineHeight = 17.sp
            )
        }
    }
}
