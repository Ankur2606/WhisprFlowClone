# 🎤 Wispr Flow Clone

A desktop voice-to-text application built with **Tauri v2 + React + Deepgram**. Hold `Ctrl+Space` to record your voice, release to transcribe and auto-paste at your cursor position.

> **📥 Download**: The built executable is available at `wispr-flow-clone.exe` in the root folder. Download it to your Windows desktop to try it out!

---

## ✨ Features

- **Push-to-Talk Global Hotkey** — `Ctrl+Space` works system-wide, even when the app is minimized
- **Real-time Transcription** — Uses Deepgram's `nova-2` model for accurate speech recognition
- **Auto Text Injection** — Transcribed text is automatically typed at your cursor position in any app
- **Recording Overlay** — Full-screen dark overlay with pulsing indicator while recording
- **Sound Feedback** — Audio cues for start, stop, and error states
- **Transcript History** — Stores up to 10 recent transcripts with copy buttons
- **Editable Latest Transcript** — Edit your last transcript before copying
- **Secure API Key Storage** — Your Deepgram key is saved locally, not in code

---

## 🏗️ System Architecture

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              WISPR FLOW CLONE                               │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  ┌───────────────────────────────────────────────────────────────────────┐  │
│  │                         FRONTEND (React)                              │  │
│  │                                                                       │  │
│  │  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  │  │
│  │  │   App.jsx   │  │ ApiKeyModal │  │  Segment    │  │   styles    │  │  │
│  │  │  (Main UI)  │  │   (.jsx)    │  │  History    │  │   (.css)    │  │  │
│  │  └──────┬──────┘  └─────────────┘  └─────────────┘  └─────────────┘  │  │
│  │         │                                                             │  │
│  │         │  ┌─────────────────────────────────────────────────────┐   │  │
│  │         │  │              BROWSER AUDIO API                      │   │  │
│  │         │  │  ┌───────────┐    ┌──────────────┐    ┌──────────┐  │   │  │
│  │         │  │  │ getUserMe │───▶│ AudioContext │───▶│  PCM     │  │   │  │
│  │         │  │  │   dia()   │    │  (16kHz)     │    │  Buffer  │  │   │  │
│  │         │  │  └───────────┘    └──────────────┘    └────┬─────┘  │   │  │
│  │         │  └─────────────────────────────────────────────┼───────┘   │  │
│  │         │                                                │           │  │
│  └─────────┼────────────────────────────────────────────────┼───────────┘  │
│            │                                                │              │
│            │ Tauri Events                                   │ WebSocket   │
│            │ (invoke/listen)                                ▼              │
│            │                                    ┌──────────────────────┐   │
│            │                                    │     DEEPGRAM API     │   │
│            │                                    │  (nova-2 streaming)  │   │
│            │                                    └──────────┬───────────┘   │
│            │                                               │               │
│            │                              Transcript JSON  │               │
│            │◀──────────────────────────────────────────────┘               │
│            │                                                               │
│  ┌─────────┴─────────────────────────────────────────────────────────────┐ │
│  │                       BACKEND (Rust/Tauri)                            │ │
│  │                                                                       │ │
│  │  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐       │ │
│  │  │   hotkey.rs     │  │   commands.rs   │  │    main.rs      │       │ │
│  │  │                 │  │                 │  │                 │       │ │
│  │  │ • Ctrl+Space    │  │ • insert_text   │  │ • App setup     │       │ │
│  │  │   detection     │  │ • copy_to_clip  │  │ • Command       │       │ │
│  │  │ • Press/Release │  │ • save_segment  │  │   registration  │       │ │
│  │  │   events        │  │ • load_segments │  │ • Hotkey init   │       │ │
│  │  │                 │  │ • save/load_key │  │                 │       │ │
│  │  └────────┬────────┘  └────────┬────────┘  └─────────────────┘       │ │
│  │           │                    │                                      │ │
│  │           │                    ▼                                      │ │
│  │           │           ┌─────────────────┐                             │ │
│  │           │           │   File System   │                             │ │
│  │           │           │ • segments.json │                             │ │
│  │           │           │ • config.json   │                             │ │
│  │           │           └─────────────────┘                             │ │
│  │           │                                                           │ │
│  │           ▼                                                           │ │
│  │  ┌─────────────────┐                                                  │ │
│  │  │  enigo (typing) │──────▶ Types text at cursor in ANY application  │ │
│  │  └─────────────────┘                                                  │ │
│  │                                                                       │ │
│  └───────────────────────────────────────────────────────────────────────┘ │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

### Data Flow (Push-to-Talk)

```
User Presses Ctrl+Space
         │
         ▼
┌─────────────────┐     hotkey-pressed      ┌─────────────────┐
│  Rust Hotkey    │ ──────────────────────▶ │   React App     │
│  (global-hotkey)│                         │                 │
└─────────────────┘                         └────────┬────────┘
                                                     │
                                                     ▼
                                            ┌─────────────────┐
                                            │  Start Audio    │
                                            │  Capture        │
                                            │  (Browser API)  │
                                            └────────┬────────┘
                                                     │
                                                     ▼
                                            ┌─────────────────┐
                                            │  Connect to     │
                                            │  Deepgram WS    │
                                            │  (buffer audio) │
                                            └────────┬────────┘
                                                     │
                                                     ▼
                                            ┌─────────────────┐
                                            │  Stream PCM     │──────┐
                                            │  Audio Data     │      │
                                            └─────────────────┘      │
                                                                     │
User Releases Ctrl+Space                                             │
         │                                                           │
         ▼                                                           ▼
┌─────────────────┐     hotkey-released     ┌─────────────────┐    Deepgram
│  Rust Hotkey    │ ──────────────────────▶ │   React App     │◀───Returns
└─────────────────┘                         │  (stop audio)   │   Transcripts
                                            └────────┬────────┘
                                                     │
                                                     ▼
                                            ┌─────────────────┐
                                            │  Save Segment   │
                                            │  (Rust backend) │
                                            └────────┬────────┘
                                                     │
                                                     ▼
                                            ┌─────────────────┐
                                            │  Insert Text    │
                                            │  at Cursor      │
                                            │  (enigo)        │
                                            └─────────────────┘
```

---

## 🛠️ Technical Stack

| Layer | Technology | Purpose |
|-------|------------|---------|
| **Desktop Framework** | Tauri v2.0 | Native app shell, IPC, system access |
| **Frontend** | React 18 + Vite | UI components, state management |
| **Speech-to-Text** | Deepgram SDK | Real-time streaming transcription |
| **Global Hotkey** | `global-hotkey` crate | System-wide keyboard shortcuts |
| **Text Injection** | `enigo` crate | Simulate keyboard typing |
| **Clipboard** | `arboard` crate | Copy text to clipboard |
| **Audio Capture** | Browser Web Audio API | Microphone access, PCM encoding |
| **Storage** | JSON files | Transcripts, API key persistence |

---

## 📁 Project Structure

```
WhisprClone/
├── src/                          # Frontend (React)
│   ├── App.jsx                   # Main app - audio, deepgram, UI
│   ├── main.jsx                  # Entry point
│   ├── styles.css                # All styling
│   └── components/
│       ├── ApiKeyModal.jsx       # API key input modal
│       └── SegmentHistory.jsx    # Transcript history list
│
├── src-tauri/                    # Backend (Rust)
│   ├── src/
│   │   ├── main.rs               # App entry, command registration
│   │   ├── hotkey.rs             # Ctrl+Space global hotkey
│   │   └── commands.rs           # Text injection, storage, clipboard
│   ├── Cargo.toml                # Rust dependencies
│   └── tauri.conf.json           # Tauri configuration
│
├── public/
│   ├── sounds/                   # Audio feedback
│   │   ├── start.mp3             # Recording started
│   │   ├── end.mp3               # Recording stopped
│   │   └── sorry.mp3             # No speech detected
│   └── favicon.ico
│
└── wispr-flow-clone.exe          # 📥 Built executable (Windows)
```

---

## 🎯 Architectural Decisions

### 1. **Browser Audio API over Native Audio**

**Decision**: Use Web Audio API (`AudioContext`, `getUserMedia`) instead of native Rust audio capture (`cpal`).

**Rationale**:
- `cpal`'s `Stream` type is not `Send` on Windows, causing thread safety issues with Tauri's async command system
- Browser API provides simpler cross-platform audio handling
- Microphone permissions are handled gracefully by the browser
- Audio buffering while Deepgram connection establishes is easier to implement

### 2. **React Overlay instead of Native Window**

**Decision**: Use a React-rendered overlay (`position: fixed`) instead of a separate Tauri window.

**Rationale**:
- Simpler state management (same React context)
- No window creation/destruction overhead
- Smoother animations and transitions
- Avoids Tauri window focus issues

### 3. **Ctrl+Space Hotkey**

**Decision**: Changed from `Win+Ctrl` to `Ctrl+Space`.

**Rationale**:
- Less likely to conflict with existing Windows shortcuts
- Similar to Wispr Flow's actual hotkey
- Space bar is easier to hold for push-to-talk
- Works reliably with `global-hotkey` crate

### 4. **Audio Buffering Strategy**

**Decision**: Buffer audio chunks while Deepgram WebSocket is connecting, then flush buffer once connected.

**Rationale**:
- Deepgram connection takes ~200-500ms to establish
- Without buffering, first words would be lost
- Buffer is flushed in order once connection opens

### 5. **Wait for Connection Close for Final Transcript**

**Decision**: Wait for Deepgram's `Close` event before considering transcript final.

**Rationale**:
- Deepgram sends multiple `isFinal: true` transcripts for different speech segments
- Only after connection closes can we be sure we have ALL transcripts
- 3-second timeout as fallback prevents infinite waiting

### 6. **Box::leak for Hotkey Manager**

**Decision**: Intentionally leak the `HotkeyManager` using `Box::leak()`.

**Rationale**:
- `GlobalHotKeyManager` must live for the entire app lifetime
- Rust would drop it when `setup()` ends
- This is a controlled, one-time memory "leak" (acceptable pattern for singletons)

---

## ⚠️ Known Limitations

1. **Windows Only** — Text injection (`enigo`) is primarily tested on Windows
2. **Deepgram Dependency** — Requires internet connection and valid API key
3. **Single Hotkey** — Only `Ctrl+Space` is supported (not customizable yet)
4. **No Offline Mode** — Cannot transcribe without Deepgram connection
5. **English Only** — Hardcoded to `en-US` language model
6. **Audio Feedback Latency** — Small delay between key release and sound
7. **No Multi-monitor Overlay** — Overlay only covers primary display

---

## 💡 Assumptions Made

1. User has a working microphone and grants permission
2. User has a Deepgram account with API credits
3. Target deployment is Windows desktop (primary testing platform)
4. User wants text inserted at current cursor position (not clipboard)
5. 10 transcript history items is sufficient for most use cases
6. 16kHz audio sample rate provides good balance of quality vs. bandwidth

---

## 🚀 Future Improvements

### 1. **AI Layer Integration**

Add an AI processing layer between Deepgram and text insertion:
- **Grammar Correction** — Fix transcription errors using GPT/Claude
- **Command Recognition** — Detect voice commands ("delete that", "new paragraph")
- **Context Awareness** — Adjust formatting based on active application
- **Smart Punctuation** — Better sentence structure and formatting

```
Audio → Deepgram → [AI Layer] → Text Injection
                       │
                       ├── Grammar fix
                       ├── Command detection
                       └── Context formatting
```

### 2. **Cache/Shortcut Layer**

Implement a key-value cache for frequently used phrases:
- **Keyword Expansion** — Say "my email" → inserts your email address
- **Custom Shortcuts** — Map voice triggers to text snippets
- **Template System** — "Meeting notes template" → inserts formatted template
- **Learning Mode** — Automatically suggest shortcuts for repeated phrases

```
┌─────────────────────────────────────────┐
│           SHORTCUT CACHE                │
├─────────────────────────────────────────┤
│  "my email"     → "user@example.com"    │
│  "my address"   → "123 Main St..."      │
│  "signature"    → "Best regards,\n..."  │
│  "meeting"      → "[Meeting Template]"  │
└─────────────────────────────────────────┘
```

### 3. **Additional Enhancements**

- [ ] Customizable hotkey configuration
- [ ] Multiple language support
- [ ] Offline transcription (Whisper.cpp)
- [ ] Voice activity detection (auto start/stop)
- [ ] Application-specific profiles
- [ ] Cloud sync for settings
- [ ] macOS and Linux support

---

## 🏃 Quick Start

### Prerequisites

- Node.js 18+
- Rust (latest stable)
- Deepgram API key ([Get one free](https://console.deepgram.com/))

### Development

```bash
# Install dependencies
npm install

# Run in development mode
npm run tauri:dev
```

### Build

```bash
# Build for production
npm run tauri:build

# Output: src-tauri/target/release/wispr-flow-clone.exe
```

---

## 📄 License

MIT License — feel free to use, modify, and distribute.

---

## 🙏 Acknowledgments

- [Wispr Flow](https://wispr.com/) — Original inspiration
- [Deepgram](https://deepgram.com/) — Excellent speech-to-text API
- [Tauri](https://tauri.app/) — Modern desktop app framework
- [global-hotkey](https://github.com/nicbarker/global-hotkey) — Cross-platform hotkeys

---

**Built with ❤️ for the Subspace assessment**
