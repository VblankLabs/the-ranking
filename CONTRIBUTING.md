# Contributing to The Ranking

Thank you for your interest in contributing to **The Ranking**!

## Development Setup

1. Install **Node.js 22+**, **Rust (stable)**, and the [Tauri 2 prerequisites](https://v2.tauri.app/start/prerequisites/).
2. Install frontend dependencies:
   ```bash
   npm install
   ```
3. Launch the app in development mode:
   ```bash
   npm run tauri dev
   ```

## Before Opening a Pull Request

Make sure all checks pass locally:

```bash
npm run check
npm run build
cargo fmt --manifest-path src-tauri/Cargo.toml -- --check
cargo clippy --manifest-path src-tauri/Cargo.toml -- -D warnings
cargo test --manifest-path src-tauri/Cargo.toml
```

## Guidelines

- Keep the app **local-first** and privacy-respecting (no telemetry, no mandatory accounts).
- Never store or read API secrets from `VITE_*` variables; use the Rust OS keyring (`src-tauri/src/secrets.rs`).
- When adding UI strings, add both Spanish (`ES_DICT`) and English (`EN_DICT`) keys in `src/lib/i18n.ts` — the i18n unit test verifies parity automatically.
- Keep commits focused and include unit tests for ELO, persistence, parser, or Rust backend changes.

## License

By contributing, you agree that your contributions will be licensed under the **GPL-3.0** license.
