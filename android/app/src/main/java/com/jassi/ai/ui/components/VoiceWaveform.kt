package com.jassi.ai.ui.components

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.unit.dp
import com.jassi.ai.model.AssistantPhase
import com.jassi.ai.ui.theme.JassiColors
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.sin

@Composable
fun VoiceWaveform(
    phase: AssistantPhase,
    audioLevel: Float,
    modifier: Modifier = Modifier
) {
    val transition = rememberInfiniteTransition(label = "waveform")
    val tick by transition.animateFloat(
        initialValue = 0f,
        targetValue = (2f * PI).toFloat(),
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 1600, easing = LinearEasing),
            repeatMode = RepeatMode.Restart
        ),
        label = "waveTick"
    )

    Canvas(
        modifier = modifier
            .fillMaxWidth()
            .height(44.dp)
    ) {
        val barCount = 32
        val gapPx = 4.dp.toPx()
        val barWidth = ((size.width - gapPx * (barCount - 1)) / barCount).coerceAtLeast(2f)
        val centerY = size.height / 2f

        for (i in 0 until barCount) {
            val normDist = abs(i - (barCount - 1) / 2f) / ((barCount - 1) / 2f)
            val envelope = 1f - normDist * 0.62f

            val amplitude = when (phase) {
                AssistantPhase.LISTENING -> {
                    val liveBoost = audioLevel.coerceIn(0.15f, 1f)
                    val harmonic = abs(sin(tick * 2f + i * 0.45f))
                    (0.18f + harmonic * 0.72f * liveBoost) * envelope
                }
                AssistantPhase.SPEAKING -> {
                    val wave = abs(sin(tick * 2f + i * 0.4f)) * 0.55f +
                        abs(cos(tick - i * 0.3f)) * 0.25f
                    (0.18f + wave) * envelope
                }
                AssistantPhase.THINKING -> {
                    val pulse = sin(tick * 1.5f - i * 0.35f).coerceAtLeast(0f)
                    (0.14f + pulse * 0.42f) * envelope
                }
                AssistantPhase.WAKE_STANDBY -> {
                    (0.10f + abs(sin(tick + i * 0.3f)) * 0.16f) * envelope
                }
                AssistantPhase.IDLE -> 0.08f
            }

            val barHeight = (amplitude * size.height).coerceIn(3.dp.toPx(), size.height - 4.dp.toPx())
            val x = i * (barWidth + gapPx)
            val y = centerY - barHeight / 2f

            val alpha = when (phase) {
                AssistantPhase.IDLE -> 0.26f
                AssistantPhase.WAKE_STANDBY -> 0.55f
                else -> 0.90f
            }

            drawRoundRect(
                brush = Brush.verticalGradient(
                    colors = listOf(
                        JassiColors.CyanBright.copy(alpha = alpha),
                        JassiColors.CyanPrimary.copy(alpha = alpha),
                        JassiColors.CyanDeep.copy(alpha = alpha * 0.75f)
                    ),
                    startY = y,
                    endY = y + barHeight
                ),
                topLeft = Offset(x, y),
                size = Size(barWidth, barHeight),
                cornerRadius = CornerRadius(barWidth / 2f, barWidth / 2f)
            )
        }
    }
}
