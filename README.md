# CapCutPlus — Cross-Device Video, Audio, Photo & 3D Studio

CapCutPlus is an offline-capable Progressive Web App (PWA) and cloud-synced multitrack editor built for desktop and mobile browsers.

## Key Capabilities

- **130+ Real Video Effects (`src/engine/effectsCatalog.ts` & `src/engine/renderer.ts`)**: Real pixel and filter rendering across Cinematic, Vintage & Retro, VHS & Glitch, RGB Split & Chromatic, Neon & Glow, Black & White, Colour Grading, Blur & Focus, Film Grain & Noise, Portrait, Nature & Landscape, Social Media, and Professional Colour. Live preview and exported video share the exact same Canvas2D / pixel pipeline.
- **Multitrack Timeline (`src/engine/timelineEngine.ts` & `src/components/EditorWorkspace.tsx`)**: Video, image, audio, text, subtitle, sticker, and 3D tracks with split, trim in/out, crop, rotate, flip H/V, speed, freeze frame, duplicate, copy/paste, ripple delete, snap, track lock/mute/hide/rename/reorder, and undo/redo history.
- **54+ Transitions & Keyframe Animation (`src/engine/transitionsCatalog.ts` & `src/engine/keyframes.ts`)**: Interactive keyframing across Position, Scale, Rotation, Opacity, Brightness, Contrast, Saturation, Blur, Temperature, and Volume with Linear, Ease In/Out, Cubic Bezier curves, and 12 Motion Presets.
- **Audio Studio (`src/engine/audioEngine.ts`)**: Real PCM waveforms, onset beat detection, silence detection, 3-band EQ, high/low-pass filters, compressor, reverb, echo delay, fades, audio extraction from video, and `OfflineAudioContext` multitrack mixing + WAV export.
- **Text, Subtitles & 3D Motion (`src/engine/subtitles.ts` & `src/components/Scene3DViewport.tsx`)**: 56+ text animations, Karaoke word highlighting, SRT/VTT import & export, plus Three.js 3D extruded titles, PBR chrome/gold/glass/neon/matte materials, and GLB/GLTF model import.
- **Export Studio (`src/components/ExportModal.tsx`)**: Client-side WebCodecs (`mp4-muxer` / `webm-muxer`) MP4 & WebM export, automatic `MediaRecorder` fallback on unsupported codecs, pure-TS GIF89a export, Source / 480p / 720p / 1080p / 1440p / 2160p scaling, quality profiles, and render queue management.
- **Photo Retouch Studio, AI Lab, Templates, Plugins & Cloud Sync**: 130+ photo looks, crop/rotate/flip/before-after, server-side Gemini AI Lab (`/api/ai/*`), editable Marketplace templates, Sandboxed Plugin SDK (`v2.4.0`), IndexedDB offline media persistence, crash recovery snapshots, and Firebase Auth + Firestore real-time sync.

## Windows 11 Setup & Running Instructions

1. **Install Node.js 22+ LTS** from nodejs.org and verify in PowerShell or Command Prompt:
   ```powershell
   node -v
   npm -v
   ```
2. **Install dependencies**:
   ```powershell
   npm install
   ```
3. **Configure environment variables** (copy `.env.example` to `.env`):
   ```powershell
   copy .env.example .env
   ```
   Set `GEMINI_API_KEY` in `.env` for server-side AI Lab features (`/api/ai/*`).
4. **Start the development server** on port 3000:
   ```powershell
   npm run dev
   ```
   Open `http://localhost:3000` in Chrome, Edge, or mobile browser.
5. **Run unit tests and production build**:
   ```powershell
   npx tsx --test src/engine/engine.test.ts
   npx tsx --test firestore.rules.test.ts
   npm run lint
   npm run build
   ```

## Browser Capabilities & Honest Notes

- **4K / 2160p Export**: Upscaling lower-resolution footage to 1440p or 2160p scales the output canvas cleanly, but does not synthesize genuine 4K camera sensor detail.
- **MP4 Encoding**: Uses hardware/browser WebCodecs (`avc1` + `mp4a.40.2` via `mp4-muxer`) when supported by the browser, and automatically falls back to `MediaRecorder` (`video/mp4` or `video/webm`) when WebCodecs H.264/AAC encoding is unavailable.
- **AI Lab Models**: Standard text, edit plan, storyboard, transcription, translation, and TTS endpoints use server-side `@google/genai` with `GEMINI_API_KEY`. Generative video (`veo-*`) and ultra-high-resolution image generation require a billed Gemini API project.
