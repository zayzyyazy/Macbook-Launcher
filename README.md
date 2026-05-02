# Universe Launcher

A **mode-based desktop workspace launcher** for macOS: pick how you’re working today, open the matching stack (apps, folders, URLs), and skip the scramble of reopening everything by hand.

| | |
| --- | --- |
| **Repo** | [github.com/zayzyyazy/Macbook-Launcher](https://github.com/zayzyyazy/Macbook-Launcher) |
| **Stack** | Tauri 2 · React 19 · TypeScript · Vite · Tailwind CSS v4 · Rust |

---

## What this is

**Universe Launcher** is a local-first desktop app that behaves like a small **workspace OS** on top of macOS:

- Each **orbit** (workspace) maps to an intent—study, research, building, writing, job search, or whatever you configure.
- Each orbit owns a **resource list**: local `.app` bundles, native Mac apps, URLs, Cursor/folder opens, etc.
- You choose a world once; the launcher opens **one resource**, **only what you checked**, **everything enabled**, or a **baseline** subset you flagged in Settings.

It is deliberately **not** a generic searchable app grid. It encodes **how you want to enter a mode**.

---

## Why it exists

The goal was a calmer ritual for starting work on a laptop: instead of juggling windows and docks, **one surface** remembers the tooling for each lane of life and opens it reliably. The UI is intentionally present—this is meant to sit where a “first-open” artifact would belong.

---

## Main features

| Area | What you get |
| --- | --- |
| **Workspace home** | Orbit/workspace cards (“constellation”) tuned for quick entry; optional gentle status hints from usage. |
| **Orbit drawer** | Per-workspace toolkit: checkbox selection, **open selected**, **open all**, **open baseline**, single-tap opens. |
| **Resource kinds** | `localApp`, `macApp`, `folder`, `url`, `cursor` (with placeholders like `__ORBIT_FOLDER__` once a folder is linked). |
| **Settings** | Real editor—workspace name, notes, accents, PAC flags, lane hints; add/remove/reorder resources; workspace delete with inline confirmation; persists to disk. |
| **Personal Action Cards (optional)** | If you use PAC, orbits can surface related cards when a PAC JSON datastore is configured. |
| **Optional AI cue** | If `OPENAI_API_KEY` is set in your environment when launching Tauri dev/build, one short heuristic line may appear (`optional_ai_hint`). No key is bundled. |
| **Data** | All config and lightweight memory live under **Application Support** (see below). Nothing is synced to cloud by this repo. |

---

## Tech stack

- **Frontend:** React 19, TypeScript, Vite 7, Tailwind CSS v4 (`@tailwindcss/vite`)
- **Desktop shell:** [Tauri 2](https://v2.tauri.app/) (`@tauri-apps/api`)
- **Backend:** Rust 2021 (serde/chrono/dirs/`open` wrappers for macOS launches)
- **Bundles:** `.app`-style macOS target (see `src-tauri/tauri.conf.json`)

---

## Screenshots

Add screenshots under [`docs/screenshots/`](docs/screenshots/) when you capture them—see [`docs/screenshots/README.md`](docs/screenshots/README.md) for conventions.

Suggested filenames: `home.png` (constellation), `panel.png` (orbit drawer), `settings.png` (editor). Commit with `git add -f docs/screenshots/home.png`, then embed in this README using standard Markdown images.

---

## Local setup

Requires **macOS**, **Node 20+** (recommended), **Rust stable** (`rustup`), and Xcode command-line tools so `cargo`/`tauri build` can link native code.

```bash
git clone https://github.com/zayzyyazy/Macbook-Launcher.git
cd Macbook-Launcher
npm install
```

Some terminals export `CI=1`, which can interfere with newer Tauri CLIs.**Unset it locally** before Tauri commands:

```bash
env -u CI npm run tauri dev
```

Seed defaults ship in-repo (`src-tauri/default_config.json`). Adjust resources and paths **in-app via Settings**, or edit the generated JSON under Application Support once the app creates it:

```
~/Library/Application Support/Universe Launcher/config.json   # workspaces + PAC settings
~/Library/Application Support/Universe Launcher/memory.json   # last orbit + light usage timestamps
```

**Never paste API keys into those files.**

---

## Build & dev scripts

```bash
# Web dev only (no native shell)
npm run dev

# Full desktop shell (recommended for real behavior)
env -u CI npm run tauri dev

# Typecheck + Vite prod bundle
npm run build

# macOS `.app` release bundle
env -u CI npm run tauri build
```

Release artifacts land under `src-tauri/target/release/bundle/macos/` (after a successful bundle).

---

## Project structure

```
Macbook-Launcher/
├── README.md                  # Project overview & setup
├── package.json               # NPM scripts / frontend deps
├── vite.config.ts
├── docs/screenshots/          # Opt-in screenshots (ignored by default)
├── src/
│   ├── App.tsx                # Universe home + drawers + persistence wiring
│   ├── components/
│   │   ├── PlanetNode.tsx
│   │   ├── OrbitPanel.tsx
│   │   └── SettingsScreen.tsx
│   ├── types.ts               # Frontend config models
│   └── state/                 # Glow / heuristic helpers
├── src-tauri/
│   ├── Cargo.toml             # Rust crate manifest
│   ├── tauri.conf.json        # Bundle + window sizing
│   ├── default_config.json    # Embedded first-run workspaces
│   └── src/
│       ├── lib.rs             # Tauri commands, launches, PAC + optional GPT hook
│       ├── config.rs          # Load/save + migrations
│       ├── launcher.rs        # macOS `open`
│       ├── paths.rs           # Application Support dirs
│       └── pac.rs             # PAC JSON sniffing helpers
└── README.md
```

---

## Current status

Universe Launcher is an **actively evolved personal launcher**. It favors clarity and correctness over cramming experimental features—the surface is intentional, Settings are real editors, and data stays on disk beside other macOS apps.

---

## Roadmap ideas

- Stronger PAC integration (lanes, previews, tighter storage discovery).
- Polished login-at-open documentation + optional installer hint automation.
- Richer presets (import/export bundles, duplicated workspace templates).
- Smoother staging-folder detection + conflict-free multi-machine sync story.
- Further motion/polish on the constellation without sacrificing responsiveness.

Contributions aren’t advertised here—forks and experiments welcome.

---

## Security & secrets

- `OPENAI_API_KEY` is read **only** from the runtime environment (`src-tauri/src/lib.rs`).
- PAC paths and workspace targets are yours to configure; defaults use **generic** `~/`-relative examples.
- If you expose this repo externally, skim diffs before push for accidental `.env` or personal absolute paths outside `~/`-style placeholders.

---

## License

Distributed under the [MIT License](LICENSE). This is the codebase—your **workspace config** under Application Support stays yours locally.

---

## Repo naming

Published as **`Macbook-Launcher`** because that’s where the codebase lives historically; **Universe Launcher** is the shipped product title inside `package.json`, `tauri.conf.json`, and the window chrome.
