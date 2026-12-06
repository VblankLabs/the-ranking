# The Ranking

[![CI](https://github.com/vblanklabs/the-ranking/actions/workflows/ci.yml/badge.svg)](https://github.com/vblanklabs/the-ranking/actions/workflows/ci.yml)
[![Licencia: GPL-3.0](https://img.shields.io/badge/License-GPL--3.0-blue.svg)](LICENSE)
[![Tauri 2](https://img.shields.io/badge/Tauri-2-FFC131?logo=tauri&logoColor=white)](https://v2.tauri.app/)

> 🇬🇧 [Read English version (README.md)](README.md)

**The Ranking** es una aplicación de escritorio rápida y *local-first* para ordenar películas, series, videojuegos, anime, libros, discos y colecciones personalizadas mediante enfrentamientos 1v1 y un motor de puntuación ELO adaptativo.

Sin cuentas, sin nube obligatoria y sin telemetría: tus colecciones, historial de partidas y portadas se guardan localmente en tu equipo.

## Funciones principales

- **Motor ELO adaptativo**: Duelos 1v1 con victoria, derrota o empate, factor K configurable, emparejamiento inteligente (equilibra exposición de ítems nuevos, cercanía de ELO y penalización a enfrentamientos recientes) e indicador de **madurez del ranking**.
- **Battle Mode Pro**: Tarjetas 3D interactivas, atajos de teclado (`←`/`1`, `→`/`2`, `Espacio`/`↓` para empate, `S` para saltar, `Ctrl+Z`/`Backspace` para **Deshacer** múltiples votos en la sesión).
- **Fuentes gratuitas sin API key listas al instalar**:
  - **Anime** mediante [Jikan](https://jikan.moe/) (MyAnimeList).
  - **Libros** mediante [Open Library](https://openlibrary.org/).
  - **Música** mediante iTunes Search API.
- **Fuentes BYOK opcionales**: Búsqueda de **Películas y Series** con TMDB y **Videojuegos** con IGDB o RAWG. Las credenciales se guardan exclusivamente en el almacén seguro del sistema operativo (`keyring`) y nunca se incluyen en el bundle ni en las copias exportadas.
- **Portadas locales y exportación PNG sin conexión**: Las portadas importadas de APIs o subidas desde disco se guardan localmente en tu directorio de datos, permitiendo uso offline y exportación instantánea de pósters **Top 10** y **Tier List (S–F)** en PNG sin errores de CORS.
- **Importación en lote y completado de portadas**: Pega listas de texto (`Título (Año)`), importa CSV genéricos o exportaciones oficiales de **Letterboxd** (`watched.csv`, `ratings.csv`, `watchlist.csv`) con detección automática de duplicados y completado opcional de portadas.
- **Interfaz bilingüe**: Cambio directo entre **Español** e **English** (con detección automática del idioma del sistema).

## Instalación

Descarga el instalador para **Windows (NSIS)**, **macOS** o **Linux (AppImage / `.deb`)** desde la sección [Releases](https://github.com/vblanklabs/the-ranking/releases).

## Desarrollo

Requisitos: Node.js 22+, npm, Rust (toolchain estable) y los [prerrequisitos de Tauri 2](https://v2.tauri.app/start/prerequisites/) para tu sistema operativo.

```bash
npm install
npm run tauri dev
```

### Comprobaciones

```bash
npm run check
npm run build
cargo fmt --manifest-path src-tauri/Cargo.toml -- --check
cargo clippy --manifest-path src-tauri/Cargo.toml -- -D warnings
cargo test --manifest-path src-tauri/Cargo.toml
```

## Privacidad y seguridad

- Los datos se guardan de forma atómica como JSON versionado (`app-state.json` + `.bak`) en el directorio de datos de la aplicación.
- Las portadas se almacenan localmente en `<app_data_dir>/covers/` validando tamaño y firma MIME.
- Las claves de API opcionales nunca se exportan en los backups JSON ni deben ponerse en variables `VITE_*`.

## Licencia

Copyright (C) 2026 vblanklabs.  
Este proyecto está publicado bajo la licencia **GNU General Public License v3.0** — consulta [LICENSE](LICENSE).
