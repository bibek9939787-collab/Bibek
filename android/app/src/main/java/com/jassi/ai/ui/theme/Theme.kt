package com.jassi.ai.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

object JassiColors {
    val ObsidianBg = Color(0xFF020408)
    val SurfaceCard = Color(0xFF050810)
    val SurfaceElevated = Color(0xFF080D18)
    val CyanPrimary = Color(0xFF22D3EE)
    val CyanBright = Color(0xFF67E8F9)
    val CyanDeep = Color(0xFF0891B2)
    val CyanBorder = Color(0x2E22D3EE)
    val TextPrimary = Color(0xFFF1F5F9)
    val TextMuted = Color(0xFF94A3B8)
    val DangerRed = Color(0xFFF43F5E)
    val DangerBg = Color(0x33881337)
    val AmberWarn = Color(0xFFFBBF24)
}

private val JassiColorScheme = darkColorScheme(
    primary = JassiColors.CyanPrimary,
    onPrimary = JassiColors.ObsidianBg,
    secondary = JassiColors.CyanDeep,
    onSecondary = JassiColors.TextPrimary,
    background = JassiColors.ObsidianBg,
    onBackground = JassiColors.TextPrimary,
    surface = JassiColors.SurfaceCard,
    onSurface = JassiColors.TextPrimary,
    surfaceVariant = JassiColors.SurfaceElevated,
    onSurfaceVariant = JassiColors.TextMuted,
    error = JassiColors.DangerRed,
    onError = Color.White
)

@Composable
fun JassiTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = JassiColorScheme,
        content = content
    )
}
