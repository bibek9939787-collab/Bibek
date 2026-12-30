package com.jassi.ai.ui.components

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.GraphicEq
import androidx.compose.material.icons.rounded.Mic
import androidx.compose.material.icons.rounded.MicOff
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.jassi.ai.model.AssistantPhase
import com.jassi.ai.ui.theme.JassiColors

@Composable
fun HolographicOrb(
    phase: AssistantPhase,
    audioLevel: Float,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val isListening = phase == AssistantPhase.LISTENING
    val isWakeStandby = phase == AssistantPhase.WAKE_STANDBY
    val isThinking = phase == AssistantPhase.THINKING
    val isSpeaking = phase == AssistantPhase.SPEAKING
    val isActive = phase != AssistantPhase.IDLE

    val transition = rememberInfiniteTransition(label = "jassiOrb")
    val outerRotation by transition.animateFloat(
        initialValue = 0f,
        targetValue = 360f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = if (isActive) 9000 else 20000, easing = LinearEasing),
            repeatMode = RepeatMode.Restart
        ),
        label = "outerRotation"
    )
    val innerRotation by transition.animateFloat(
        initialValue = 360f,
        targetValue = 0f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = if (isActive) 6500 else 15000, easing = LinearEasing),
            repeatMode = RepeatMode.Restart
        ),
        label = "innerRotation"
    )
    val pulseProgress by transition.animateFloat(
        initialValue = 0f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 1700),
            repeatMode = RepeatMode.Restart
        ),
        label = "pulseProgress"
    )

    val reactiveScale by animateFloatAsState(
        targetValue = if (isListening || isSpeaking) 1f + audioLevel.coerceIn(0f, 1f) * 0.12f else 1f,
        animationSpec = tween(durationMillis = 120),
        label = "reactiveScale"
    )

    val statusText = when (phase) {
        AssistantPhase.LISTENING -> "Listening"
        AssistantPhase.WAKE_STANDBY -> "Standby"
        AssistantPhase.THINKING -> "Thinking"
        AssistantPhase.SPEAKING -> "Speaking"
        AssistantPhase.IDLE -> "START VOICE CHAT"
    }

    val a11yDescription = when (phase) {
        AssistantPhase.LISTENING -> "Stop microphone listening"
        AssistantPhase.WAKE_STANDBY -> "Wake standby active. Tap to speak now"
        AssistantPhase.THINKING -> "JASSI AI is thinking"
        AssistantPhase.SPEAKING -> "JASSI AI is speaking. Tap to interrupt"
        AssistantPhase.IDLE -> "Tap to start voice listening"
    }

    Box(
        contentAlignment = Alignment.Center,
        modifier = modifier
            .size(196.dp)
            .semantics { contentDescription = a11yDescription }
    ) {
        // Rotating holographic telemetry rings + pulse waves
        Canvas(modifier = Modifier.size(196.dp)) {
            val center = Offset(size.width / 2f, size.height / 2f)
            val baseRadius = size.minDimension * 0.36f

            // Ambient radial halo
            drawCircle(
                brush = Brush.radialGradient(
                    colors = listOf(
                        JassiColors.CyanPrimary.copy(alpha = if (isListening) 0.32f else if (isActive) 0.20f else 0.11f),
                        Color.Transparent
                    ),
                    center = center,
                    radius = size.minDimension * 0.50f
                ),
                center = center,
                radius = size.minDimension * 0.50f
            )

            // Expanding pulse ring when listening or speaking
            if (isListening || isSpeaking) {
                val pulseRadius = baseRadius + (size.minDimension * 0.13f * pulseProgress)
                drawCircle(
                    color = JassiColors.CyanBright.copy(alpha = (1f - pulseProgress) * 0.55f),
                    radius = pulseRadius,
                    center = center,
                    style = Stroke(width = 2.dp.toPx())
                )
            }

            // Outer dashed orbital ring
            val outerR = size.minDimension * 0.45f
            drawArc(
                color = JassiColors.CyanPrimary.copy(alpha = if (isActive) 0.8f else 0.35f),
                startAngle = outerRotation,
                sweepAngle = 260f,
                useCenter = false,
                topLeft = Offset(center.x - outerR, center.y - outerR),
                size = Size(outerR * 2f, outerR * 2f),
                style = Stroke(
                    width = 1.5.dp.toPx(),
                    cap = StrokeCap.Round,
                    pathEffect = PathEffect.dashPathEffect(floatArrayOf(18f, 10f), 0f)
                )
            )

            // Counter-rotating inner orbital arc
            val innerR = size.minDimension * 0.40f
            drawArc(
                color = JassiColors.CyanBright.copy(alpha = if (isActive) 0.9f else 0.3f),
                startAngle = innerRotation,
                sweepAngle = 110f,
                useCenter = false,
                topLeft = Offset(center.x - innerR, center.y - innerR),
                size = Size(innerR * 2f, innerR * 2f),
                style = Stroke(width = 2.2.dp.toPx(), cap = StrokeCap.Round)
            )
            drawArc(
                color = JassiColors.CyanDeep.copy(alpha = if (isActive) 0.75f else 0.25f),
                startAngle = innerRotation + 180f,
                sweepAngle = 110f,
                useCenter = false,
                topLeft = Offset(center.x - innerR, center.y - innerR),
                size = Size(innerR * 2f, innerR * 2f),
                style = Stroke(width = 2.2.dp.toPx(), cap = StrokeCap.Round)
            )
        }

        // Tactile glowing core orb button
        Box(
            contentAlignment = Alignment.Center,
            modifier = Modifier
                .size(136.dp)
                .graphicsLayer {
                    scaleX = reactiveScale
                    scaleY = reactiveScale
                }
                .clip(CircleShape)
                .clickable(
                    interactionSource = remember { MutableInteractionSource() },
                    indication = null,
                    role = Role.Button,
                    onClick = onClick
                )
        ) {
            Canvas(modifier = Modifier.size(136.dp)) {
                val center = Offset(size.width / 2f, size.height / 2f)
                val radius = size.minDimension / 2f
                drawCircle(
                    brush = Brush.radialGradient(
                        colors = listOf(
                            Color(0x66A5F3FC),
                            Color(0x4D06B6D4),
                            Color(0xDD083344),
                            Color(0xFF030712)
                        ),
                        center = Offset(size.width * 0.35f, size.height * 0.30f),
                        radius = radius * 1.15f
                    ),
                    center = center,
                    radius = radius
                )
                drawCircle(
                    color = if (isListening) JassiColors.CyanBright else JassiColors.CyanPrimary.copy(alpha = if (isActive) 0.7f else 0.4f),
                    center = center,
                    radius = radius - 1.5.dp.toPx(),
                    style = Stroke(width = if (isListening) 2.5.dp.toPx() else 1.5.dp.toPx())
                )
            }

            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.Center
            ) {
                val icon = when (phase) {
                    AssistantPhase.THINKING -> Icons.Rounded.AutoAwesome
                    AssistantPhase.SPEAKING -> Icons.Rounded.GraphicEq
                    AssistantPhase.LISTENING, AssistantPhase.WAKE_STANDBY -> Icons.Rounded.Mic
                    AssistantPhase.IDLE -> Icons.Rounded.MicOff
                }
                Icon(
                    imageVector = icon,
                    contentDescription = null,
                    tint = if (isActive) JassiColors.CyanBright else JassiColors.CyanPrimary,
                    modifier = Modifier.size(34.dp)
                )
                Spacer(modifier = Modifier.height(4.dp))
                Text(
                    text = statusText,
                    color = JassiColors.TextPrimary,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Medium
                )
            }
        }
    }
}
