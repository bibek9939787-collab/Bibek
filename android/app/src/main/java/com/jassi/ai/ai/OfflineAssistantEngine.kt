package com.jassi.ai.ai

import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import com.jassi.ai.model.JassiLanguage
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

data class OfflineReply(
    val text: String,
    val detectedLanguage: JassiLanguage,
    val requiresOnline: Boolean = false
)

object OfflineAssistantEngine {

    fun isNetworkOnline(context: Context): Boolean {
        val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
            ?: return false
        val network = cm.activeNetwork ?: return false
        val caps = cm.getNetworkCapabilities(network) ?: return false
        return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) &&
            caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
    }

    fun respondOffline(query: String, preferredLanguage: JassiLanguage): OfflineReply {
        val clean = query.trim()
        val lower = clean.lowercase(Locale.ROOT)
        val lang = when {
            preferredLanguage != JassiLanguage.AUTO -> preferredLanguage
            clean.any { it in '\u0900'..'\u097F' } -> JassiLanguage.HINDI
            else -> JassiLanguage.ENGLISH
        }

        if (Regex("(who created|who made|owner|किसने बनाया|मालिक कौन|कसले बनायो)").containsMatchIn(lower)) {
            return OfflineReply("मुझे Bibek Mahato ने बनाया है। (Offline Mode)", JassiLanguage.HINDI)
        }

        if (Regex("(weather|forecast|news|headline|currency|exchange|search the web|मौसम|समाचार)").containsMatchIn(lower)) {
            val msg = when (lang) {
                JassiLanguage.HINDI -> "बॉस, अभी OFFLINE MODE सक्रिय है। लाइव मौसम, ताज़ा समाचार, या इंटरनेट खोज ऑफलाइन उपलब्ध नहीं है।"
                JassiLanguage.NEPALI -> "बोस, अहिले OFFLINE MODE चालु छ। लाइभ मौसम वा ताजा समाचार अफलाइनमा उपलब्ध हुँदैन।"
                else -> "Boss, you are in OFFLINE MODE. Live weather, breaking news, currency exchange, and web search require internet."
            }
            return OfflineReply(msg, lang, requiresOnline = true)
        }

        if (Regex("(what time|current time|what date|today's date|समय|तारीख|कति बज्यो)").containsMatchIn(lower)) {
            val formatted = SimpleDateFormat("hh:mm a, EEE MMM d, yyyy", Locale.getDefault()).format(Date())
            return OfflineReply("Local offline time & date: $formatted", lang)
        }

        val cleanedMath = lower
            .removePrefix("calculate ")
            .removePrefix("solve ")
            .removePrefix("what is ")
            .trim()
            .trimEnd('?')

        if (cleanedMath.matches(Regex("[0-9+\\-*/().\\s]+")) && cleanedMath.any { it.isDigit() }) {
            val evaluated = evalSimpleMath(cleanedMath)
            if (evaluated != null) {
                return OfflineReply("Offline calculation: $cleanedMath = $evaluated", lang)
            }
        }

        return OfflineReply(
            text = "Boss, you are in OFFLINE MODE. Local calculations, date/time, and offline Notes & Reminders are active. Connect to internet for full Gemini AI.",
            detectedLanguage = lang,
            requiresOnline = true
        )
    }

    private fun evalSimpleMath(expr: String): String? {
        return try {
            var pos = -1
            var ch = 0
            fun nextChar() {
                ch = if (++pos < expr.length) expr[pos].code else -1
            }
            fun eat(c: Int): Boolean {
                while (ch == ' '.code) nextChar()
                if (ch == c) {
                    nextChar()
                    return true
                }
                return false
            }
            lateinit var parseExpr: () -> Double
            lateinit var parseTerm: () -> Double
            lateinit var parseFactor: () -> Double

            parseFactor = {
                if (eat('+'.code)) parseFactor()
                else if (eat('-'.code)) -parseFactor()
                else {
                    val start = pos
                    val x = if (eat('('.code)) {
                        val inner = parseExpr()
                        eat(')'.code)
                        inner
                    } else if (ch in '0'.code..'9'.code || ch == '.'.code) {
                        while (ch in '0'.code..'9'.code || ch == '.'.code) nextChar()
                        expr.substring(start, pos).toDouble()
                    } else {
                        throw IllegalArgumentException("Bad char")
                    }
                    x
                }
            }
            parseTerm = {
                var x = parseFactor()
                while (true) {
                    x = when {
                        eat('*'.code) -> x * parseFactor()
                        eat('/'.code) -> x / parseFactor()
                        else -> break
                    }
                }
                x
            }
            parseExpr = {
                var x = parseTerm()
                while (true) {
                    x = when {
                        eat('+'.code) -> x + parseTerm()
                        eat('-'.code) -> x - parseTerm()
                        else -> break
                    }
                }
                x
            }
            nextChar()
            val value = parseExpr()
            if (pos < expr.length || !value.isFinite()) null
            else if (value % 1.0 == 0.0) value.toLong().toString()
            else String.format(Locale.US, "%.4f", value).trimEnd('0').trimEnd('.')
        } catch (_: Exception) {
            null
        }
    }
}
