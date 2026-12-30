package com.jassi.ai.ui.components

import android.content.Context
import android.graphics.Bitmap
import android.graphics.ImageDecoder
import android.os.Build
import android.provider.MediaStore
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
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
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.Image
import androidx.compose.material.icons.rounded.Notifications
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.jassi.ai.ai.GeminiResult
import com.jassi.ai.ai.JassiGeminiRepository
import com.jassi.ai.device.DeviceIntegrationManager
import com.jassi.ai.model.JassiConstants
import com.jassi.ai.model.JassiLanguage
import com.jassi.ai.model.NoteItem
import com.jassi.ai.model.PersonalityStyle
import com.jassi.ai.model.ReminderItem
import com.jassi.ai.ui.theme.JassiColors
import kotlinx.coroutines.launch

@Composable
fun CalculatorPanel(
    onExplainInChat: (String) -> Unit
) {
    var expr by remember { mutableStateOf("") }
    var result by remember { mutableStateOf("0") }
    val keys = listOf(
        listOf("C", "(", ")", "÷"),
        listOf("7", "8", "9", "×"),
        listOf("4", "5", "6", "−"),
        listOf("1", "2", "3", "+"),
        listOf("0", ".", "⌫", "=")
    )

    Surface(
        color = JassiColors.SurfaceCard,
        shape = RoundedCornerShape(18.dp),
        border = BorderStroke(1.dp, JassiColors.CyanBorder),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(
            verticalArrangement = Arrangement.spacedBy(10.dp),
            modifier = Modifier.padding(14.dp)
        ) {
            Row(
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier.fillMaxWidth()
            ) {
                Text("Calculator", color = JassiColors.CyanPrimary, fontWeight = FontWeight.SemiBold, fontSize = 16.sp)
                OutlinedButton(
                    onClick = { onExplainInChat("Explain step by step: $expr = $result") },
                    enabled = expr.isNotEmpty(),
                    border = BorderStroke(1.dp, JassiColors.CyanBorder)
                ) {
                    Text("Explain with AI", color = JassiColors.CyanBright, fontSize = 12.sp)
                }
            }

            Surface(
                color = JassiColors.ObsidianBg,
                shape = RoundedCornerShape(12.dp),
                border = BorderStroke(1.dp, JassiColors.CyanBorder),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    horizontalAlignment = Alignment.End,
                    modifier = Modifier.padding(14.dp)
                ) {
                    Text(expr.ifEmpty { "0" }, color = JassiColors.TextMuted, fontSize = 14.sp)
                    Spacer(modifier = Modifier.height(4.dp))
                    Text(result, color = JassiColors.CyanBright, fontSize = 28.sp, fontWeight = FontWeight.Bold)
                }
            }

            keys.forEach { row ->
                Row(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    row.forEach { key ->
                        val isEquals = key == "="
                        Button(
                            onClick = {
                                when (key) {
                                    "C" -> {
                                        expr = ""
                                        result = "0"
                                    }
                                    "⌫" -> if (expr.isNotEmpty()) expr = expr.dropLast(1)
                                    "=" -> result = evaluateSimpleExpression(expr)
                                    else -> expr += key
                                }
                            },
                            colors = ButtonDefaults.buttonColors(
                                containerColor = if (isEquals) JassiColors.CyanPrimary else JassiColors.SurfaceElevated,
                                contentColor = if (isEquals) JassiColors.ObsidianBg else JassiColors.TextPrimary
                            ),
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier
                                .weight(1f)
                                .height(48.dp)
                        ) {
                            Text(key, fontSize = 16.sp, fontWeight = FontWeight.SemiBold)
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun ImageVisionPanel(
    language: JassiLanguage,
    onSpeakResult: (String, JassiLanguage) -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val repository = remember { JassiGeminiRepository(context.applicationContext) }
    var bitmap by remember { mutableStateOf<Bitmap?>(null) }
    var prompt by remember { mutableStateOf("Explain everything in this image clearly.") }
    var reply by remember { mutableStateOf("") }
    var loading by remember { mutableStateOf(false) }

    val picker = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        if (uri != null) {
            bitmap = try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                    ImageDecoder.decodeBitmap(
                        ImageDecoder.createSource(context.contentResolver, uri)
                    ) { decoder, _, _ ->
                        decoder.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
                    }
                } else {
                    @Suppress("DEPRECATION")
                    MediaStore.Images.Media.getBitmap(context.contentResolver, uri)
                }
            } catch (_: Exception) {
                null
            }
            reply = ""
        }
    }

    Surface(
        color = JassiColors.SurfaceCard,
        shape = RoundedCornerShape(18.dp),
        border = BorderStroke(1.dp, JassiColors.CyanBorder),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(
            verticalArrangement = Arrangement.spacedBy(10.dp),
            modifier = Modifier.padding(14.dp)
        ) {
            Row(
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier.fillMaxWidth()
            ) {
                Text("AI Image Vision", color = JassiColors.CyanPrimary, fontWeight = FontWeight.SemiBold, fontSize = 16.sp)
                Button(
                    onClick = { picker.launch("image/*") },
                    colors = ButtonDefaults.buttonColors(
                        containerColor = JassiColors.CyanPrimary,
                        contentColor = JassiColors.ObsidianBg
                    )
                ) {
                    Icon(Icons.Rounded.Image, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(modifier = Modifier.width(6.dp))
                    Text("Choose Image", fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                }
            }

            bitmap?.let { bmp ->
                Image(
                    bitmap = bmp.asImageBitmap(),
                    contentDescription = "Selected image preview",
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(180.dp)
                )
            }

            OutlinedTextField(
                value = prompt,
                onValueChange = { prompt = it },
                placeholder = { Text("Ask JASSI AI about this image or run OCR…", color = JassiColors.TextMuted) },
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = JassiColors.CyanPrimary,
                    unfocusedBorderColor = JassiColors.CyanBorder,
                    focusedTextColor = JassiColors.TextPrimary,
                    unfocusedTextColor = JassiColors.TextPrimary
                ),
                modifier = Modifier.fillMaxWidth()
            )

            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                OutlinedButton(
                    onClick = {
                        prompt = "Perform OCR and extract all visible text accurately from this image."
                    },
                    border = BorderStroke(1.dp, JassiColors.CyanBorder),
                    modifier = Modifier.weight(1f)
                ) {
                    Text("OCR Text", color = JassiColors.CyanBright, fontSize = 11.sp)
                }
                OutlinedButton(
                    onClick = {
                        prompt = "Explain this diagram or educational figure step by step in simple terms."
                    },
                    border = BorderStroke(1.dp, JassiColors.CyanBorder),
                    modifier = Modifier.weight(1f)
                ) {
                    Text("Explain Diagram", color = JassiColors.CyanBright, fontSize = 11.sp)
                }
            }

            Button(
                onClick = {
                    val bmp = bitmap ?: return@Button
                    loading = true
                    scope.launch {
                        when (val res = repository.analyzeImage(bmp, prompt, language)) {
                            is GeminiResult.Success -> {
                                reply = res.reply
                                onSpeakResult(res.reply, res.detectedLanguage)
                            }
                            is GeminiResult.Failure -> reply = res.errorMessage
                        }
                        loading = false
                    }
                },
                enabled = bitmap != null && !loading,
                colors = ButtonDefaults.buttonColors(
                    containerColor = JassiColors.CyanPrimary,
                    contentColor = JassiColors.ObsidianBg
                ),
                modifier = Modifier
                    .fillMaxWidth()
                    .height(46.dp)
            ) {
                if (loading) {
                    CircularProgressIndicator(color = JassiColors.ObsidianBg, modifier = Modifier.size(18.dp))
                } else {
                    Text("Analyze Image", fontWeight = FontWeight.SemiBold)
                }
            }

            if (reply.isNotEmpty()) {
                Surface(
                    color = JassiColors.SurfaceElevated,
                    shape = RoundedCornerShape(12.dp),
                    border = BorderStroke(1.dp, JassiColors.CyanBorder),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(reply, color = JassiColors.TextPrimary, fontSize = 13.sp, modifier = Modifier.padding(12.dp))
                }
            }
        }
    }
}

@Composable
fun WebSearchPanel(
    onRunSearchQuery: (String) -> Unit
) {
    var query by remember { mutableStateOf("") }
    Surface(
        color = JassiColors.SurfaceCard,
        shape = RoundedCornerShape(18.dp),
        border = BorderStroke(1.dp, JassiColors.CyanBorder),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(
            verticalArrangement = Arrangement.spacedBy(10.dp),
            modifier = Modifier.padding(14.dp)
        ) {
            Text("Web Search", color = JassiColors.CyanPrimary, fontWeight = FontWeight.SemiBold, fontSize = 16.sp)
            Text(
                "Ask JASSI AI to research worldwide topics, facts, science, or current knowledge.",
                color = JassiColors.TextMuted,
                fontSize = 12.sp
            )
            OutlinedTextField(
                value = query,
                onValueChange = { query = it },
                placeholder = { Text("Search anything worldwide…", color = JassiColors.TextMuted) },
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
                    if (query.isNotBlank()) {
                        onRunSearchQuery("Search and summarize accurately: ${query.trim()}")
                        query = ""
                    }
                },
                enabled = query.isNotBlank(),
                colors = ButtonDefaults.buttonColors(
                    containerColor = JassiColors.CyanPrimary,
                    contentColor = JassiColors.ObsidianBg
                ),
                modifier = Modifier
                    .fillMaxWidth()
                    .height(46.dp)
            ) {
                Icon(Icons.Rounded.Search, contentDescription = null, modifier = Modifier.size(18.dp))
                Spacer(modifier = Modifier.width(6.dp))
                Text("Search with JASSI AI", fontWeight = FontWeight.SemiBold)
            }
        }
    }
}

@Composable
fun NotesPanel() {
    val context = LocalContext.current
    val prefs = remember { context.getSharedPreferences("jassi_notes", Context.MODE_PRIVATE) }
    var notes by remember {
        mutableStateOf(loadNotes(prefs.getString("items", null)))
    }
    var title by remember { mutableStateOf("") }
    var body by remember { mutableStateOf("") }

    Surface(
        color = JassiColors.SurfaceCard,
        shape = RoundedCornerShape(18.dp),
        border = BorderStroke(1.dp, JassiColors.CyanBorder),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.padding(14.dp)) {
            Text("Notes", color = JassiColors.CyanPrimary, fontWeight = FontWeight.SemiBold, fontSize = 16.sp)
            OutlinedTextField(
                value = title,
                onValueChange = { title = it },
                placeholder = { Text("Note title…", color = JassiColors.TextMuted) },
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = JassiColors.CyanPrimary,
                    unfocusedBorderColor = JassiColors.CyanBorder,
                    focusedTextColor = JassiColors.TextPrimary,
                    unfocusedTextColor = JassiColors.TextPrimary
                ),
                modifier = Modifier.fillMaxWidth()
            )
            OutlinedTextField(
                value = body,
                onValueChange = { body = it },
                placeholder = { Text("Write note details…", color = JassiColors.TextMuted) },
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
                        if (title.isNotBlank() || body.isNotBlank()) {
                            val updated = listOf(NoteItem(title = title.ifBlank { "Note" }, content = body)) + notes
                            notes = updated
                            prefs.edit().putString("items", serializeNotes(updated)).apply()
                            title = ""
                            body = ""
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = JassiColors.CyanPrimary, contentColor = JassiColors.ObsidianBg),
                    modifier = Modifier.weight(1f)
                ) {
                    Text("Save Smart Note", fontWeight = FontWeight.SemiBold)
                }
                OutlinedButton(
                    onClick = {
                        val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as? android.content.ClipboardManager
                        val clipText = clipboard?.primaryClip?.getItemAt(0)?.coerceToText(context)?.toString().orEmpty()
                        if (clipText.isNotBlank()) {
                            body = if (body.isBlank()) clipText else "$body\n$clipText"
                        }
                    },
                    border = BorderStroke(1.dp, JassiColors.CyanBorder)
                ) {
                    Text("Paste Clipboard", color = JassiColors.CyanBright, fontSize = 12.sp)
                }
            }

            notes.forEach { note ->
                Surface(
                    color = JassiColors.SurfaceElevated,
                    shape = RoundedCornerShape(12.dp),
                    border = BorderStroke(1.dp, JassiColors.CyanBorder),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                        modifier = Modifier.padding(12.dp)
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(note.title, color = JassiColors.CyanBright, fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
                            if (note.content.isNotBlank()) {
                                Text(note.content, color = JassiColors.TextPrimary, fontSize = 13.sp)
                            }
                        }
                        IconButton(onClick = {
                            val updated = notes.filterNot { it.id == note.id }
                            notes = updated
                            prefs.edit().putString("items", serializeNotes(updated)).apply()
                        }) {
                            Icon(Icons.Rounded.Delete, contentDescription = "Delete note", tint = JassiColors.TextMuted)
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun RemindersPanel() {
    val context = LocalContext.current
    val prefs = remember { context.getSharedPreferences("jassi_reminders", Context.MODE_PRIVATE) }
    var reminders by remember {
        mutableStateOf(loadReminders(prefs.getString("items", null)))
    }
    var title by remember { mutableStateOf("") }
    var due by remember { mutableStateOf("") }
    var dailyStudy by remember { mutableStateOf(false) }
    var filterMode by remember { mutableStateOf("all") } // all | pending | completed
    var editingId by remember { mutableStateOf<String?>(null) }
    var editTitle by remember { mutableStateOf("") }
    var editDue by remember { mutableStateOf("") }

    val pendingList = reminders.filterNot { it.completed }
    val completedList = reminders.filter { it.completed }
    val shownList = when (filterMode) {
        "pending" -> pendingList
        "completed" -> completedList
        else -> pendingList + completedList
    }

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
                Text("Smart Reminders", color = JassiColors.CyanPrimary, fontWeight = FontWeight.SemiBold, fontSize = 16.sp)
                OutlinedButton(
                    onClick = {
                        val studyItem = ReminderItem(
                            title = "Daily Study Session",
                            dueTime = "19:00",
                            dailyStudy = true,
                            notifyEnabled = true
                        )
                        val updated = listOf(studyItem) + reminders
                        reminders = updated
                        prefs.edit().putString("items", serializeReminders(updated)).apply()
                        DeviceIntegrationManager.postReminderNotification(
                            context,
                            "Daily Study Reminder Scheduled",
                            "Daily study session set for 19:00."
                        )
                    },
                    border = BorderStroke(1.dp, JassiColors.CyanBorder)
                ) {
                    Text("+ Daily Study", color = JassiColors.CyanBright, fontSize = 11.sp)
                }
            }

            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth()) {
                listOf(
                    "all" to "All (${reminders.size})",
                    "pending" to "Pending (${pendingList.size})",
                    "completed" to "Done (${completedList.size})"
                ).forEach { (key, label) ->
                    val selected = filterMode == key
                    OutlinedButton(
                        onClick = { filterMode = key },
                        border = BorderStroke(1.dp, if (selected) JassiColors.CyanPrimary else JassiColors.CyanBorder),
                        modifier = Modifier.weight(1f)
                    ) {
                        Text(label, color = if (selected) JassiColors.CyanBright else JassiColors.TextMuted, fontSize = 11.sp)
                    }
                }
            }

            OutlinedTextField(
                value = title,
                onValueChange = { title = it },
                placeholder = { Text("Reminder title…", color = JassiColors.TextMuted) },
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = JassiColors.CyanPrimary,
                    unfocusedBorderColor = JassiColors.CyanBorder,
                    focusedTextColor = JassiColors.TextPrimary,
                    unfocusedTextColor = JassiColors.TextPrimary
                ),
                modifier = Modifier.fillMaxWidth()
            )
            OutlinedTextField(
                value = due,
                onValueChange = { due = it },
                placeholder = { Text("Time (e.g. 19:00 or 7:30 PM)", color = JassiColors.TextMuted) },
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = JassiColors.CyanPrimary,
                    unfocusedBorderColor = JassiColors.CyanBorder,
                    focusedTextColor = JassiColors.TextPrimary,
                    unfocusedTextColor = JassiColors.TextPrimary
                ),
                modifier = Modifier.fillMaxWidth()
            )
            Row(
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier.fillMaxWidth()
            ) {
                Text("Daily Study Reminder", color = JassiColors.TextPrimary, fontSize = 12.sp)
                Switch(
                    checked = dailyStudy,
                    onCheckedChange = { dailyStudy = it },
                    colors = SwitchDefaults.colors(checkedThumbColor = JassiColors.ObsidianBg, checkedTrackColor = JassiColors.CyanPrimary)
                )
            }
            Button(
                onClick = {
                    if (title.isNotBlank()) {
                        val newItem = ReminderItem(
                            title = title.trim(),
                            dueTime = due.ifBlank { if (dailyStudy) "19:00" else "Today" },
                            dailyStudy = dailyStudy,
                            notifyEnabled = true
                        )
                        val updated = listOf(newItem) + reminders
                        reminders = updated
                        prefs.edit().putString("items", serializeReminders(updated)).apply()
                        DeviceIntegrationManager.postReminderNotification(
                            context,
                            newItem.title,
                            "Scheduled for ${newItem.dueTime}"
                        )
                        title = ""
                        due = ""
                        dailyStudy = false
                    }
                },
                colors = ButtonDefaults.buttonColors(containerColor = JassiColors.CyanPrimary, contentColor = JassiColors.ObsidianBg),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text("Add & Schedule Reminder", fontWeight = FontWeight.SemiBold)
            }

            shownList.forEach { rem ->
                Surface(
                    color = JassiColors.SurfaceElevated,
                    shape = RoundedCornerShape(12.dp),
                    border = BorderStroke(1.dp, JassiColors.CyanBorder),
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable {
                            val updated = reminders.map { if (it.id == rem.id) it.copy(completed = !it.completed) else it }
                            reminders = updated
                            prefs.edit().putString("items", serializeReminders(updated)).apply()
                        }
                ) {
                    Column(modifier = Modifier.padding(12.dp)) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween,
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = if (rem.completed) "✓ ${rem.title}" else rem.title,
                                    color = if (rem.completed) JassiColors.TextMuted else JassiColors.TextPrimary,
                                    fontWeight = FontWeight.Medium,
                                    fontSize = 14.sp
                                )
                                Text(
                                    text = buildString {
                                        append(rem.dueTime)
                                        if (rem.dailyStudy) append(" · Daily Study")
                                    },
                                    color = JassiColors.CyanPrimary,
                                    fontSize = 12.sp
                                )
                            }
                            Row {
                                IconButton(onClick = {
                                    DeviceIntegrationManager.postReminderNotification(
                                        context,
                                        rem.title,
                                        "Reminder scheduled for ${rem.dueTime}"
                                    )
                                }) {
                                    Icon(Icons.Rounded.Notifications, contentDescription = "Notify reminder", tint = JassiColors.CyanPrimary)
                                }
                                IconButton(onClick = {
                                    editingId = rem.id
                                    editTitle = rem.title
                                    editDue = rem.dueTime
                                }) {
                                    Icon(Icons.Rounded.Edit, contentDescription = "Edit reminder", tint = JassiColors.CyanBright)
                                }
                                IconButton(onClick = {
                                    val updated = reminders.filterNot { it.id == rem.id }
                                    reminders = updated
                                    prefs.edit().putString("items", serializeReminders(updated)).apply()
                                }) {
                                    Icon(Icons.Rounded.Delete, contentDescription = "Delete reminder", tint = JassiColors.TextMuted)
                                }
                            }
                        }

                        if (editingId == rem.id) {
                            Spacer(modifier = Modifier.height(8.dp))
                            OutlinedTextField(
                                value = editTitle,
                                onValueChange = { editTitle = it },
                                modifier = Modifier.fillMaxWidth()
                            )
                            Spacer(modifier = Modifier.height(6.dp))
                            OutlinedTextField(
                                value = editDue,
                                onValueChange = { editDue = it },
                                modifier = Modifier.fillMaxWidth()
                            )
                            Spacer(modifier = Modifier.height(6.dp))
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Button(
                                    onClick = {
                                        val updated = reminders.map {
                                            if (it.id == rem.id) it.copy(title = editTitle.ifBlank { it.title }, dueTime = editDue.ifBlank { it.dueTime })
                                            else it
                                        }
                                        reminders = updated
                                        prefs.edit().putString("items", serializeReminders(updated)).apply()
                                        editingId = null
                                    },
                                    colors = ButtonDefaults.buttonColors(containerColor = JassiColors.CyanPrimary, contentColor = JassiColors.ObsidianBg)
                                ) {
                                    Text("Save Edit", fontSize = 12.sp)
                                }
                                OutlinedButton(onClick = { editingId = null }) {
                                    Text("Cancel", color = JassiColors.TextMuted, fontSize = 12.sp)
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun SettingsPanel(
    handsFreeActive: Boolean,
    wakeModeEnabled: Boolean,
    isMuted: Boolean,
    voiceSpeed: Float,
    voiceVolume: Float,
    selectedLanguage: JassiLanguage,
    selectedPersonality: PersonalityStyle,
    onToggleHandsFree: () -> Unit,
    onToggleWakeMode: () -> Unit,
    onToggleMute: () -> Unit,
    onVoiceSpeedChange: (Float) -> Unit,
    onVoiceVolumeChange: (Float) -> Unit,
    onSelectLanguage: (JassiLanguage) -> Unit,
    onSelectPersonality: (PersonalityStyle) -> Unit,
    onResetChat: () -> Unit,
    onOpenAppSettings: () -> Unit
) {
    Surface(
        color = JassiColors.SurfaceCard,
        shape = RoundedCornerShape(18.dp),
        border = BorderStroke(1.dp, JassiColors.CyanBorder),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(12.dp), modifier = Modifier.padding(14.dp)) {
            Text("Voice, Personality & Settings", color = JassiColors.CyanPrimary, fontWeight = FontWeight.SemiBold, fontSize = 16.sp)

            SettingsToggleRow(
                title = "Two-Way Voice Chat (START VOICE CHAT)",
                subtitle = "Automatically send spoken questions & restart listening after female TTS reply",
                checked = handsFreeActive,
                onCheckedChange = { onToggleHandsFree() }
            )

            SettingsToggleRow(
                title = "Wake Word (\"Hey Jassi\")",
                subtitle = "On-device wake standby with foreground notification controls",
                checked = wakeModeEnabled,
                onCheckedChange = { onToggleWakeMode() }
            )

            SettingsToggleRow(
                title = if (isMuted) "RESUME SPEAKER" else "MUTE SPEAKER",
                subtitle = "Mute or resume female Text-to-Speech while keeping voice loop active",
                checked = isMuted,
                onCheckedChange = { onToggleMute() }
            )

            // Female Voice Speed & Volume Sliders
            Surface(
                color = JassiColors.SurfaceElevated,
                shape = RoundedCornerShape(12.dp),
                border = BorderStroke(1.dp, JassiColors.CyanBorder),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.padding(12.dp)) {
                    Row(
                        horizontalArrangement = Arrangement.SpaceBetween,
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text("Voice Speed", color = JassiColors.TextPrimary, fontSize = 13.sp, fontWeight = FontWeight.Medium)
                        Text("${String.format("%.2f", voiceSpeed)}x", color = JassiColors.CyanBright, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                    }
                    Slider(
                        value = voiceSpeed,
                        onValueChange = onVoiceSpeedChange,
                        valueRange = 0.7f..1.4f,
                        colors = SliderDefaults.colors(
                            thumbColor = JassiColors.CyanBright,
                            activeTrackColor = JassiColors.CyanPrimary,
                            inactiveTrackColor = JassiColors.ObsidianBg
                        )
                    )

                    Row(
                        horizontalArrangement = Arrangement.SpaceBetween,
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text("Speaker Volume", color = JassiColors.TextPrimary, fontSize = 13.sp, fontWeight = FontWeight.Medium)
                        Text("${(voiceVolume * 100).toInt()}%", color = JassiColors.CyanBright, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                    }
                    Slider(
                        value = voiceVolume,
                        onValueChange = onVoiceVolumeChange,
                        valueRange = 0f..1f,
                        colors = SliderDefaults.colors(
                            thumbColor = JassiColors.CyanBright,
                            activeTrackColor = JassiColors.CyanPrimary,
                            inactiveTrackColor = JassiColors.ObsidianBg
                        )
                    )
                }
            }

            Text("Preferred Language", color = JassiColors.CyanBright, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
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
                        val active = lang == selectedLanguage
                        Box(
                            contentAlignment = Alignment.Center,
                            modifier = Modifier
                                .weight(1f)
                                .height(36.dp)
                                .background(
                                    color = if (active) JassiColors.CyanPrimary.copy(alpha = 0.2f) else Color.Transparent,
                                    shape = RoundedCornerShape(8.dp)
                                )
                                .clickable { onSelectLanguage(lang) }
                        ) {
                            Text(
                                text = lang.displayLabel,
                                color = if (active) JassiColors.CyanBright else JassiColors.TextMuted,
                                fontSize = 11.sp,
                                fontWeight = if (active) FontWeight.SemiBold else FontWeight.Normal,
                                maxLines = 1
                            )
                        }
                    }
                }
            }

            Text("Personal AI Personality", color = JassiColors.CyanBright, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
            Column(verticalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth()) {
                PersonalityStyle.entries.chunked(2).forEach { pair ->
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth()) {
                        pair.forEach { style ->
                            val active = style == selectedPersonality
                            Surface(
                                color = if (active) JassiColors.CyanPrimary.copy(alpha = 0.2f) else JassiColors.ObsidianBg,
                                shape = RoundedCornerShape(10.dp),
                                border = BorderStroke(1.dp, if (active) JassiColors.CyanPrimary else JassiColors.CyanBorder),
                                modifier = Modifier
                                    .weight(1f)
                                    .clickable { onSelectPersonality(style) }
                            ) {
                                Column(modifier = Modifier.padding(10.dp)) {
                                    Text(style.label, color = if (active) JassiColors.CyanBright else JassiColors.TextPrimary, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                                    Text(style.subtitle, color = JassiColors.TextMuted, fontSize = 10.sp)
                                }
                            }
                        }
                    }
                }
            }

            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                OutlinedButton(
                    onClick = onResetChat,
                    border = BorderStroke(1.dp, JassiColors.CyanBorder),
                    modifier = Modifier.weight(1f)
                ) {
                    Icon(Icons.Rounded.Refresh, contentDescription = null, tint = JassiColors.CyanPrimary, modifier = Modifier.size(16.dp))
                    Spacer(modifier = Modifier.width(6.dp))
                    Text("Clear Chat", color = JassiColors.TextPrimary, fontSize = 12.sp)
                }

                OutlinedButton(
                    onClick = onOpenAppSettings,
                    border = BorderStroke(1.dp, JassiColors.CyanBorder),
                    modifier = Modifier.weight(1f)
                ) {
                    Icon(Icons.Rounded.Settings, contentDescription = null, tint = JassiColors.CyanPrimary, modifier = Modifier.size(16.dp))
                    Spacer(modifier = Modifier.width(6.dp))
                    Text("Permissions", color = JassiColors.TextPrimary, fontSize = 12.sp)
                }
            }
        }
    }
}

@Composable
private fun SettingsToggleRow(
    title: String,
    subtitle: String,
    checked: Boolean,
    onCheckedChange: (Boolean) -> Unit
) {
    Surface(
        color = JassiColors.SurfaceElevated,
        shape = RoundedCornerShape(12.dp),
        border = BorderStroke(1.dp, JassiColors.CyanBorder),
        modifier = Modifier.fillMaxWidth()
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp)
        ) {
            Column(modifier = Modifier.weight(1f).padding(end = 10.dp)) {
                Text(title, color = JassiColors.TextPrimary, fontSize = 13.sp, fontWeight = FontWeight.Medium)
                Text(subtitle, color = JassiColors.TextMuted, fontSize = 11.sp, lineHeight = 15.sp)
            }
            Switch(
                checked = checked,
                onCheckedChange = onCheckedChange,
                colors = SwitchDefaults.colors(
                    checkedThumbColor = JassiColors.ObsidianBg,
                    checkedTrackColor = JassiColors.CyanPrimary,
                    uncheckedThumbColor = JassiColors.TextMuted,
                    uncheckedTrackColor = JassiColors.ObsidianBg
                )
            )
        }
    }
}

@Composable
fun MoreCreatorsPanel() {
    Surface(
        color = JassiColors.SurfaceCard,
        shape = RoundedCornerShape(18.dp),
        border = BorderStroke(1.dp, JassiColors.CyanBorder),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.padding(14.dp)) {
            Text("About JASSI AI", color = JassiColors.CyanPrimary, fontWeight = FontWeight.SemiBold, fontSize = 16.sp)
            Text(JassiConstants.CREATOR_CREDIT, color = JassiColors.CyanBright, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
            Text(
                "• Continuous hands-free female voice assistant in English, हिन्दी, and नेपाली.\n" +
                    "• Foreground microphone service activates only with your permission.\n" +
                    "• Never secretly records or uploads background audio.\n" +
                    "• Persistent notification & STOP VOICE CHAT give instant cut-off control.",
                color = JassiColors.TextMuted,
                fontSize = 12.sp,
                lineHeight = 18.sp
            )
        }
    }
}

private fun evaluateSimpleExpression(raw: String): String {
    val expr = raw.replace("×", "*").replace("÷", "/").replace("−", "-").trim()
    if (expr.isEmpty()) return "0"
    return try {
        val result = SimpleMathParser(expr).parse()
        if (result % 1.0 == 0.0) result.toLong().toString() else String.format("%.6f", result).trimEnd('0').trimEnd('.')
    } catch (_: Exception) {
        "Error"
    }
}

private class SimpleMathParser(private val str: String) {
    private var pos = -1
    private var ch = 0

    private fun nextChar() {
        ch = if (++pos < str.length) str[pos].code else -1
    }

    private fun eat(charToEat: Int): Boolean {
        while (ch == ' '.code) nextChar()
        if (ch == charToEat) {
            nextChar()
            return true
        }
        return false
    }

    fun parse(): Double {
        nextChar()
        val x = parseExpression()
        if (pos < str.length) throw IllegalArgumentException("Unexpected character")
        return x
    }

    private fun parseExpression(): Double {
        var x = parseTerm()
        while (true) {
            when {
                eat('+'.code) -> x += parseTerm()
                eat('-'.code) -> x -= parseTerm()
                else -> return x
            }
        }
    }

    private fun parseTerm(): Double {
        var x = parseFactor()
        while (true) {
            when {
                eat('*'.code) -> x *= parseFactor()
                eat('/'.code) -> x /= parseFactor()
                else -> return x
            }
        }
    }

    private fun parseFactor(): Double {
        if (eat('+'.code)) return parseFactor()
        if (eat('-'.code)) return -parseFactor()
        val startPos = pos
        val x: Double
        if (eat('('.code)) {
            x = parseExpression()
            eat(')'.code)
        } else if (ch in '0'.code..'9'.code || ch == '.'.code) {
            while (ch in '0'.code..'9'.code || ch == '.'.code) nextChar()
            x = str.substring(startPos, pos).toDouble()
        } else {
            throw IllegalArgumentException("Unexpected")
        }
        return x
    }
}

private fun serializeNotes(items: List<NoteItem>): String =
    items.joinToString("\n§\n") { "${it.id}|~|${it.title}|~|${it.content}|~|${it.updatedAt}" }

private fun loadNotes(raw: String?): List<NoteItem> {
    if (raw.isNullOrBlank()) return emptyList()
    return raw.split("\n§\n").mapNotNull { row ->
        val p = row.split("|~|")
        if (p.size >= 4) NoteItem(p[0], p[1], p[2], p[3]) else null
    }
}

private fun serializeReminders(items: List<ReminderItem>): String =
    items.joinToString("\n§\n") { "${it.id}|~|${it.title}|~|${it.dueTime}|~|${it.completed}|~|${it.dailyStudy}|~|${it.notifyEnabled}" }

private fun loadReminders(raw: String?): List<ReminderItem> {
    if (raw.isNullOrBlank()) return emptyList()
    return raw.split("\n§\n").mapNotNull { row ->
        val p = row.split("|~|")
        when {
            p.size >= 6 -> ReminderItem(p[0], p[1], p[2], p[3].toBoolean(), p[4].toBoolean(), p[5].toBoolean())
            p.size >= 4 -> ReminderItem(p[0], p[1], p[2], p[3].toBoolean())
            else -> null
        }
    }
}
