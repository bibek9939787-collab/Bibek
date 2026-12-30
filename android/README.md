# JASSI AI — Native Android (Kotlin + Jetpack Compose)

Phase 2 native Android implementation for **JASSI AI**, featuring a foreground microphone service for lock-screen voice operation, on-device `"Hey Jassi"` wake-word detection, multilingual Speech-to-Text & Text-to-Speech (English, हिन्दी, नेपाली), and secure **Firebase AI Logic** Gemini integration with zero hardcoded API keys.

---

## 1. Prerequisites

- **Android Studio**: Ladybug (2024.2.1) or newer with **JDK 17**
- **Android SDK**: `compileSdk = 35`, `minSdk = 26` (Android 8.0+)
- **Firebase Project** (free Spark or Blaze plan with Firebase AI Logic enabled)

---

## 2. Firebase AI Logic Setup (No Exposed API Keys)

JASSI AI uses **Firebase AI Logic** (`com.google.firebase:firebase-ai`) and **Firebase App Check** so no Gemini API key is ever stored in Kotlin code, Gradle scripts, or `AndroidManifest.xml`.

1. Open the [Firebase Console](https://console.firebase.google.com/) and create or select your project.
2. Go to **Project Settings → Your Apps → Add Android App**:
   - **Android package name**: `com.jassi.ai`
   - Download `google-services.json` and place it in:
     ```
     android/app/google-services.json
     ```
3. In the left sidebar, open **Build → AI Logic** (or **Firebase AI Logic**) and click **Get Started**:
   - Enable the **Gemini Developer API** provider (`GenerativeBackend.googleAI()`).
4. *(Recommended for production)* Open **Build → App Check**:
   - Register your Android app with **Play Integrity** for release builds.
   - For debug testing on an emulator or USB device, copy the debug secret printed in Logcat (`DebugAppCheckProviderFactory`) and register it under **App Check → Apps → Manage debug tokens**.

---

## 3. Open & Run in Android Studio

1. Launch **Android Studio** and click **Open**.
2. Select the **`android/`** directory inside this repository (not the web root).
3. Wait for **Gradle Sync** to finish (`Gradle 8.9`, `AGP 8.7.3`, `Kotlin 2.0.21`).
4. Connect a physical Android device (recommended for real microphone + offline speech testing) or launch an emulator with microphone input enabled.
5. Click **Run (`app`)**.
6. On first voice tap, grant **Microphone (`RECORD_AUDIO`)** and **Notifications (`POST_NOTIFICATIONS`)** permissions.

---

## 4. Build Debug & Release APKs

From Android Studio or terminal inside `android/`:

### Build Debug APK
```bash
# macOS / Linux
./gradlew assembleDebug

# Windows
gradlew.bat assembleDebug
```
Output APK path:
```
android/app/build/outputs/apk/debug/app-debug.apk
```

### Build Signed Release APK
1. In Android Studio, select **Build → Generate Signed App Bundle / APK → APK**.
2. Create or select your `.jks` keystore and choose the `release` build variant (ProGuard/R8 minification and `PlayIntegrityAppCheckProviderFactory` are pre-configured).
3. Or via Gradle CLI after configuring signing in `app/build.gradle.kts`:
   ```bash
   ./gradlew assembleRelease
   ```
   Output APK path:
   ```
   android/app/build/outputs/apk/release/app-release.apk
   ```

---

## 5. Architecture & Safety Overview

| Component | File | Purpose |
| :--- | :--- | :--- |
| Foreground Voice Service | `service/JassiVoiceService.kt` | Runs with `foregroundServiceType="microphone"`, persistent notification (`START VOICE CHAT` / `STOP VOICE CHAT`), self-speaker echo suppression, network retry recovery, partial WakeLock, lock-screen operation |
| Wake-Word Detector | `voice/OnDeviceWakeWordDetector.kt` | Implements `WakeWordDetector` interface for `"Hey Jassi"` using Android on-device `SpeechRecognizer` (`createOnDeviceSpeechRecognizer` on API 31+); never silently records or uploads raw audio |
| Gemini AI Repository | `ai/JassiGeminiRepository.kt` | Secure `Firebase.ai(GenerativeBackend.googleAI())` integration (`gemini-2.5-flash` + `gemini-2.5-flash-lite` fallback), 3x 503 exponential backoff, creator identity (Bibek Mahato), Hindi/Nepali/English/Bhojpuri support |
| Text-to-Speech | `voice/JassiTextToSpeech.kt` | Female voice selector with configurable speed (`0.7x–1.4x`) & volume (`0%–100%`) speaking replies in `hi-IN`, `ne-NP` (with `hi-IN` fallback), and `en-US`/`en-IN` |
| Device Integration | `device/DeviceIntegrationManager.kt`, `ui/components/DeviceControlPanel.kt` | User-confirmed native Android intents (`PackageManager` app launcher, `AlarmClock.ACTION_SET_ALARM`, `CalendarContract.Events`, `NotificationCompat`, supported `Settings.ACTION_*`) with explicit `AlertDialog` confirmation before every action |
| Offline AI Engine | `ai/OfflineAssistantEngine.kt` | `ConnectivityManager` ONLINE/OFFLINE detection, local math evaluator, date/time, creator identity, and honest refusal for online-only queries |
| Privacy & Security Vault | `security/JassiSecurityManager.kt` | AES-256 `EncryptedSharedPreferences` (`MasterKey`), salted SHA-256 PIN lock, and `BiometricPrompt` hardware unlock (`FragmentActivity`) |
| Multi-Device Sync | `sync/SyncConflictManager.kt` | Timestamp-based cross-device JSON snapshot merge and conflict detector (Keep Local / Incoming / Both) |
| Jetpack Compose HUD | `ui/JassiScreen.kt`, `ui/components/SystemInfoPanel.kt`, `ui/components/JassiToolPanels.kt`, `ui/components/AdvancedFeaturePanels.kt` | Black & neon cyan futuristic UI with `START VOICE CHAT`, `STOP VOICE CHAT`, `MUTE SPEAKER` / `RESUME SPEAKER`, `HolographicOrb`, `VoiceWaveform`, `SystemInfoPanel`, and 12 tabs |

---

## 6. Device Integration & Privacy Safeguards

- **Confirmation Before Sensitive Actions**: Launching installed apps, setting device alarms (`SET_ALARM`), inserting Calendar events, posting notifications, and opening system settings (`Wi-Fi`, `Bluetooth`, `Display`, `Sound`) all show an explicit Jetpack Compose confirmation dialog (`AlertDialog`) before firing any Android `Intent`.
- **No Hidden Background Actions**: Alarms use `EXTRA_SKIP_UI = false` so the user always sees and confirms the Android Clock screen, microphone recording only runs when explicitly started with a visible persistent foreground notification, and `ClipboardManager` is accessed strictly on explicit `"Paste Clipboard"` tap.

---

## 7. Nine Core Features & Optional Integrations

1. **Voice Assistant**: Continuous Hindi/Nepali/English speech loop + natural female TTS + `"Hey Jassi"` wake standby.
2. **Real-Time Internet**: Live search, weather, sports/news headlines, currency converter, clickable source links & timestamps.
3. **Android Phone Control**: Launch installed apps, open system settings, set alarms & calendar reminders with explicit confirmation dialogs (`DeviceIntegrationManager.kt`).
4. **Smart Reminders**: Create, edit, delete, schedule `NotificationCompat` alerts, Daily Study preset (`19:00`), Pending & Done filter tabs.
5. **Personal AI Personality**: Configurable speaking style (`Warm & Friendly`, `Study Tutor`, `Concise & Fast`, `Calm & Formal`), female pitch/speed, persisted language preference.
6. **Offline AI (`OfflineAssistantEngine.kt`)**: Online/Offline indicator, offline calculator, basic local commands, offline notes & optional MediaPipe + Gemma 2B (`com.google.mediapipe:tasks-genai:0.10.22`).
7. **Document & Image Analysis**: Upload images & documents, run OCR extraction or explain educational diagrams.
8. **Coding & Math Assistant**: Quick calculations, problem breakdown, and code generation/explanation via JASSI backend or Firebase AI Logic.
9. **AI Image Generator (`AiImageGeneratorPanel`)**: Connects cleanly to the Node backend (`POST /api/image-generate` — default `http://10.0.2.2:3000` on Android Emulator or your PC LAN IP on physical devices) and saves generated images into `Pictures/JassiAI` via `MediaStore`. Optional `HF_API_TOKEN` can be set in `.env` on the Node backend for Hugging Face FLUX generation (automatically falling back to Pollinations AI).

