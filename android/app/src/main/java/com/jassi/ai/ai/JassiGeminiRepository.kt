package com.jassi.ai.ai

import android.content.Context
import android.graphics.Bitmap
import android.util.Log
import com.google.firebase.Firebase
import com.google.firebase.FirebaseApp
import com.google.firebase.ai.Chat
import com.google.firebase.ai.ai
import com.google.firebase.ai.type.Content
import com.google.firebase.ai.type.FirebaseAIException
import com.google.firebase.ai.type.GenerativeBackend
import com.google.firebase.ai.type.PromptBlockedException
import com.google.firebase.ai.type.QuotaExceededException
import com.google.firebase.ai.type.ResponseStoppedException
import com.google.firebase.ai.type.content
import com.jassi.ai.model.JassiConstants
import com.jassi.ai.model.JassiLanguage
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import java.io.IOException
import java.net.UnknownHostException

sealed class GeminiResult {
    data class Success(
        val reply: String,
        val detectedLanguage: JassiLanguage
    ) : GeminiResult()

    data class Failure(val errorMessage: String) : GeminiResult()
}

class JassiGeminiRepository(private val appContext: Context) {

    private val requestMutex = Mutex()
    private val conversationHistory = mutableListOf<Content>()
    private var activeChat: Chat? = null
    private var activeModelName: String? = null
    private var activeLanguage: JassiLanguage? = null
    private var lastPromptKey: String = ""
    private var lastPromptAtMs: Long = 0L

    fun resetSession() {
        conversationHistory.clear()
        activeChat = null
        activeModelName = null
        activeLanguage = null
        lastPromptKey = ""
        lastPromptAtMs = 0L
    }

    suspend fun analyzeImage(
        bitmap: Bitmap,
        prompt: String,
        languagePreference: JassiLanguage
    ): GeminiResult = withContext(Dispatchers.IO) {
        if (FirebaseApp.getApps(appContext).isEmpty()) {
            return@withContext GeminiResult.Failure(
                "Firebase AI Logic सेटअप अधूरा है। कृपया google-services.json को android/app/ में रखें।"
            )
        }
        val cleanPrompt = prompt.trim().ifEmpty {
            "Describe and explain everything clearly shown in this image."
        }
        requestMutex.withLock {
            for (modelName in listOf(PRIMARY_MODEL, FALLBACK_MODEL)) {
                for (attempt in 0..MAX_503_RETRIES) {
                    try {
                        val model = Firebase.ai(backend = GenerativeBackend.googleAI()).generativeModel(
                            modelName = modelName,
                            systemInstruction = content(role = "system") {
                                text(buildSystemInstruction(languagePreference))
                            }
                        )
                        val response = model.generateContent(
                            content {
                                image(bitmap)
                                text(cleanPrompt)
                            }
                        )
                        val replyText = response.text?.trim()
                        if (!replyText.isNullOrEmpty()) {
                            val detected = detectResponseLanguage(replyText, languagePreference)
                            return@withLock GeminiResult.Success(replyText, detected)
                        }
                    } catch (e: FirebaseAIException) {
                        if (isTransient503OrUnavailable(e) && attempt < MAX_503_RETRIES) {
                            delay(800L * (1 shl attempt))
                            continue
                        }
                        break
                    } catch (e: Exception) {
                        if (attempt < MAX_503_RETRIES) {
                            delay(800L * (1 shl attempt))
                            continue
                        }
                        return@withLock GeminiResult.Failure(toFriendlyHindiError(e))
                    }
                }
            }
            GeminiResult.Failure(toFriendlyHindiError(null))
        }
    }

    suspend fun askJassi(
        userPrompt: String,
        languagePreference: JassiLanguage
    ): GeminiResult = withContext(Dispatchers.IO) {
        val cleanPrompt = userPrompt.trim()
        if (cleanPrompt.isEmpty()) {
            return@withContext GeminiResult.Failure("कृपया पहले अपना सवाल बोलें या लिखें, बॉस।")
        }

        if (FirebaseApp.getApps(appContext).isEmpty()) {
            return@withContext GeminiResult.Failure(
                "Firebase AI Logic सेटअप अधूरा है। कृपया Firebase Console से google-services.json डाउनलोड करके android/app/ में रखें।"
            )
        }

        requestMutex.withLock {
            val now = System.currentTimeMillis()
            val dedupKey = "${languagePreference.name}:${cleanPrompt.lowercase()}"
            if (dedupKey == lastPromptKey && (now - lastPromptAtMs) < 2500L) {
                return@withLock GeminiResult.Failure("आपका सवाल प्रोसेस हो रहा है, बॉस।")
            }
            lastPromptKey = dedupKey
            lastPromptAtMs = now

            val candidateModels = listOf(PRIMARY_MODEL, FALLBACK_MODEL)
            var lastError: Throwable? = null

            for (modelName in candidateModels) {
                for (attempt in 0..MAX_503_RETRIES) {
                    try {
                        Log.d(TAG, "Sending query to model=$modelName attempt=${attempt + 1}")
                        val chat = getOrCreateChat(modelName, languagePreference)
                        val response = chat.sendMessage(cleanPrompt)
                        val replyText = response.text?.trim()

                        if (!replyText.isNullOrEmpty()) {
                            conversationHistory.add(content(role = "user") { text(cleanPrompt) })
                            conversationHistory.add(content(role = "model") { text(replyText) })
                            if (conversationHistory.size > 24) {
                                val excess = conversationHistory.size - 24
                                repeat(excess) { conversationHistory.removeAt(0) }
                            }
                            val detected = detectResponseLanguage(replyText, languagePreference)
                            return@withLock GeminiResult.Success(
                                reply = replyText,
                                detectedLanguage = detected
                            )
                        }
                        lastError = IllegalStateException("Empty response from $modelName")
                        Log.w(TAG, "Empty response text from model=$modelName")
                    } catch (e: PromptBlockedException) {
                        Log.w(TAG, "Prompt blocked by safety filter", e)
                        return@withLock GeminiResult.Failure(
                            "माफ़ कीजिए बॉस, सुरक्षा कारणों से इस सवाल का जवाब नहीं दिया जा सका।"
                        )
                    } catch (e: ResponseStoppedException) {
                        Log.w(TAG, "Response stopped early", e)
                        return@withLock GeminiResult.Failure(
                            "माफ़ कीजिए बॉस, जवाब पूरा नहीं बन पाया। कृपया दोबारा पूछें।"
                        )
                    } catch (e: QuotaExceededException) {
                        lastError = e
                        Log.w(TAG, "Quota exceeded on $modelName", e)
                        if (attempt < MAX_503_RETRIES) {
                            delay(800L * (1 shl attempt))
                            continue
                        }
                    } catch (e: FirebaseAIException) {
                        lastError = e
                        Log.e(TAG, "FirebaseAIException on $modelName", e)
                        if (isTransient503OrUnavailable(e) && attempt < MAX_503_RETRIES) {
                            delay(800L * (1 shl attempt)) // 800ms, 1600ms, 3200ms
                            continue
                        }
                        break
                    } catch (e: UnknownHostException) {
                        Log.e(TAG, "No internet connection", e)
                        return@withLock GeminiResult.Failure(
                            "इंटरनेट कनेक्शन नहीं है। कृपया Wi-Fi या मोबाइल डेटा चालू करके फिर पूछें, बॉस।"
                        )
                    } catch (e: IOException) {
                        lastError = e
                        Log.w(TAG, "IOException on $modelName", e)
                        if (attempt < MAX_503_RETRIES) {
                            delay(800L * (1 shl attempt))
                            continue
                        }
                    } catch (e: Exception) {
                        lastError = e
                        Log.e(TAG, "Unexpected error on $modelName", e)
                        break
                    }
                }
            }

            return@withLock GeminiResult.Failure(toFriendlyHindiError(lastError))
        }
    }

    private fun isTransient503OrUnavailable(e: Throwable): Boolean {
        val msg = e.localizedMessage?.lowercase().orEmpty()
        return msg.contains("503") ||
            msg.contains("unavailable") ||
            msg.contains("high demand") ||
            msg.contains("overloaded") ||
            msg.contains("temporarily")
    }

    private fun toFriendlyHindiError(error: Throwable?): String {
        val msg = error?.localizedMessage?.lowercase().orEmpty()
        return when {
            msg.contains("503") ||
                msg.contains("unavailable") ||
                msg.contains("high demand") ->
                "माफ़ कीजिए बॉस, अभी Gemini AI सर्वर पर ज़्यादा लोड है। कृपया कुछ सेकंड बाद फिर से पूछें।"
            error is QuotaExceededException || msg.contains("quota") ->
                "माफ़ कीजिए बॉस, अभी रिक्वेस्ट की सीमा पूरी हो गई है। कृपया थोड़ी देर बाद दोबारा पूछें।"
            else ->
                "माफ़ कीजिए बॉस, अभी Gemini AI से जुड़ने में अस्थायी समस्या आ रही है। कृपया कुछ देर बाद फिर प्रयास करें।"
        }
    }

    private fun getOrCreateChat(
        modelName: String,
        languagePreference: JassiLanguage
    ): Chat {
        val existing = activeChat
        if (existing != null &&
            activeModelName == modelName &&
            activeLanguage == languagePreference
        ) {
            return existing
        }

        val model = Firebase.ai(backend = GenerativeBackend.googleAI()).generativeModel(
            modelName = modelName,
            systemInstruction = content(role = "system") {
                text(buildSystemInstruction(languagePreference))
            }
        )

        val newChat = model.startChat(history = conversationHistory.takeLast(12))
        activeChat = newChat
        activeModelName = modelName
        activeLanguage = languagePreference
        return newChat
    }

    private fun buildSystemInstruction(language: JassiLanguage): String {
        val creator = JassiConstants.CREATOR_NAME
        val languageDirective = when (language) {
            JassiLanguage.HINDI ->
                "Always respond in natural, clear, conversational Hindi (हिन्दी, Devanagari script)."
            JassiLanguage.NEPALI ->
                "Always respond in natural, clear, conversational Nepali (नेपाली, Devanagari script)."
            JassiLanguage.ENGLISH ->
                "Always respond in clear, natural, conversational English."
            JassiLanguage.AUTO ->
                "Detect the user's language automatically and respond in that same language (English, Hindi, Roman Hindi, Bhojpuri, or Nepali). If the user speaks or types Hindi, Bhojpuri, or Nepali in Devanagari, reply in clean Devanagari script."
        }

        return """
            You are JASSI AI, a warm, intelligent, futuristic female AI voice assistant.
            Address the user respectfully as "Boss" when greeting or acknowledging naturally (e.g., "Hello Boss!"), without over-repeating it in every sentence.

            Creator Identity Fact (CRITICAL):
            Your sole creator and owner is $creator. NEVER mention any other creator names.
            If anyone asks "Who created you?", "Who made you?", "तुम्हें किसने बनाया?", "तुम्हारा मालिक कौन है?", or any question in English, Hindi, Nepali, or Roman Hindi about who created, made, or owns JASSI AI, you MUST answer exactly: "मुझे Bibek Mahato ने बनाया है।"

            Knowledge Domains:
            Answer worldwide general knowledge questions accurately, and provide thorough, clear support across mathematics, science, history, technology, and education.

            Language Rule:
            $languageDirective

            Honesty & Accuracy Rule (CRITICAL):
            Never invent, guess, or fabricate facts, numbers, dates, formulas, or answers when you are uncertain. If you do not know or cannot verify something, state clearly that you are uncertain.

            Style:
            Keep responses clear, well-structured, and easy to speak aloud via Android Text-to-Speech.
        """.trimIndent()
    }

    private fun detectResponseLanguage(
        text: String,
        requested: JassiLanguage
    ): JassiLanguage {
        if (requested != JassiLanguage.AUTO) return requested
        val hasDevanagari = text.any { it in '\u0900'..'\u097F' }
        if (!hasDevanagari) return JassiLanguage.ENGLISH

        val nepaliMarkers = Regex(
            "(छ|छन्|छु|हो|होइन|तपाईं|तपाई|मलाई|गर्न|गर्नुहोस्|नेपाली|नेपाल|कसरी|किन|के हो|हुन्|थियो|रहेको|छैन)"
        )
        return if (nepaliMarkers.containsMatchIn(text)) {
            JassiLanguage.NEPALI
        } else {
            JassiLanguage.HINDI
        }
    }

    companion object {
        private const val TAG = "JassiGeminiRepository"
        private const val PRIMARY_MODEL = "gemini-2.5-flash"
        private const val FALLBACK_MODEL = "gemini-2.5-flash-lite"
        private const val MAX_503_RETRIES = 3
    }
}
