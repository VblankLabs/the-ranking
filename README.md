<p align="center">
  <img src="src-tauri/icons/128x128@2x.png" alt="The Ranking icon" width="84" />
</p>

<h1 align="center">The Ranking</h1>

[![CI](https://github.com/vblanklabs/the-ranking/actions/workflows/ci.yml/badge.svg)](https://github.com/vblanklabs/the-ranking/actions/workflows/ci.yml)
[![License: GPL-3.0](https://img.shields.io/badge/License-GPL--3.0-blue.svg)](LICENSE)
[![Tauri 2](https://img.shields.io/badge/Tauri-2-FFC131?logo=tauri&logoColor=white)](https://v2.tauri.app/)

> 🇪🇸 [Leer versión en español (README.es.md)](README.es.md)

**The Ranking** is a fast, local-first desktop application for ranking movies, TV shows, video games, anime, books, music albums, and custom collections using 1v1 matchups and an adaptive ELO rating engine.

No accounts, no cloud lock-in, no telemetry — your collections, match history, and cover artwork live locally on your machine.

<!-- Hero Showcase -->
<p align="center">
  <img src="docs/screenshots/battle-mode.png" alt="The Ranking — Battle Mode 1v1 ELO Showdown" width="100%" />
</p>

## Screenshots

<table>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/collection-ranking.png" alt="Collection ELO Leaderboard" />
      <p align="center"><sub><b>Collection Leaderboard</b> — ELO tiers (S–F), win rates, maturity bar &amp; instant filters</sub></p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/export-png.png" alt="Offline Top 10 Poster & Tier List PNG Export" />
      <p align="center"><sub><b>Offline PNG Export</b> — Shareable Top 10 Poster &amp; Tier List rendered 100% locally</sub></p>
    </td>
  </tr>
  <tr>
    <td colspan="2" align="center">
      <img src="docs/screenshots/item-detail.png" alt="Item ELO Rating, Sparkline History & Match Log" width="76%" />
      <p align="center"><sub><b>Item Analytics</b> — ELO rating, W-D-L breakdown, sparkline trend &amp; full head-to-head history</sub></p>
    </td>
  </tr>
</table>

## Features

- **Adaptive ELO Engine**: Pairwise 1v1 battles with win, loss, or draw outcomes, configurable K-factor, smart matchup selection (balancing underplayed items, rating proximity, and repeat-matchup cooldowns), and a live **Ranking Maturity** indicator.
- **Battle Mode Pro**: Smooth 3D card interactions, keyboard-first controls (`←`/`1`, `→`/`2`, `Space`/`↓` for draw, `S` to skip, `Ctrl+Z`/`Backspace` for multi-step **Undo**).
- **Binary Placement & Direct Duels**: Calibrate any newly added item into its exact rank in ~log₂(N) binary-search battles, or pick any two contenders for a manual **A vs B** showdown.
- **Tournament Bracket Mode**: Run 4, 8, 16, or 32-item single-elimination brackets (Top ELO seeded or random shuffle) with live visual bracket tracking and optional ELO updates.
- **Visual Themes & Update Checker**: Switch between **Dark Cockpit**, **Pure OLED Black**, and **Light** themes, with built-in GitHub Releases update notifications.
- **Zero-Key Public Sources Out of the Box**:
  - **Anime** via [Jikan](https://jikan.moe/) (MyAnimeList) — no API key required.
  - **Books** via [Open Library](https://openlibrary.org/) — no API key required.
  - **Music** via iTunes Search API — no API key required.
- **Optional BYOK Sources**: Search **Movies & TV** via TMDB and **Video Games** via IGDB or RAWG. Credentials are stored exclusively in your operating system's secure keychain (`keyring`) and never bundled into the frontend or exported backups.
- **Local Cover Storage & Offline PNG Export**: Covers from API searches or local uploads are saved in your app data folder, making the app work offline and enabling crisp, CORS-free **Top 10 Poster** and **Tier List (S–F)** PNG exports.
- **Bulk Import & Cover Enrichment**: Paste a plain-text list (`Title (Year)`), upload a generic CSV, or import official **Letterboxd** exports (`watched.csv`, `ratings.csv`, `watchlist.csv`) with automatic duplicate detection and one-click cover enrichment.
- **Bilingual UI**: Switch seamlessly between **English** and **Español** (auto-detected from system locale).

## Installation

Download the latest installer for **Windows (NSIS)**, **macOS**, or **Linux (AppImage / `.deb`)** from the [Releases](https://github.com/vblanklabs/the-ranking/releases) page.

## Development

### Prerequisites

- Node.js 22+ and npm
- Rust (stable toolchain)
- [Tauri 2 system prerequisites](https://v2.tauri.app/start/prerequisites/) for your platform

### Run Locally

```bash
npm install
npm run tauri dev
```

### Checks & Tests

```bash
npm run check
npm run build
cargo fmt --manifest-path src-tauri/Cargo.toml -- --check
cargo clippy --manifest-path src-tauri/Cargo.toml -- -D warnings
cargo test --manifest-path src-tauri/Cargo.toml
```

### Packaging (Windows NSIS)

```bash
npm run bundle:windows
```

## Privacy & Security

- Collection data is stored atomically as versioned JSON (`app-state.json` + `.bak`) in your OS application data directory.
- Cover images are stored locally inside `<app_data_dir>/covers/` with strict MIME signature and size validation.
- Optional API credentials (TMDB, IGDB, RAWG) are stored in the OS credential store and are never included in JSON exports. Never put API keys into `VITE_*` environment variables.

## Contributing

Contributions are welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request.

## License

Copyright (C) 2026 vblanklabs.  
This project is licensed under the **GNU General Public License v3.0** — see [LICENSE](LICENSE) for details.
