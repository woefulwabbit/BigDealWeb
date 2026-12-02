# Big Deal Web

A pure client-side web port of **Big Deal**, the cryptographic duplicate bridge hand generator, extended with WebAssembly double-dummy analysis and printable vector PDF hand records.

Everything runs locally in the browser—no server, no telemetry, and no dealt hands ever leave your machine.

## Features

- **Tournament-Safe Blind Dealing**
  - Dealt hands are never displayed on screen, and manual random seeds cannot be injected in the UI.
  - **Two-step Deal → Download workflow**: deal boards once into memory, then download multiple formats or PDF page layouts from the exact same deals (with double-dummy results cached in memory).
- **Cryptographic PRNG & Gödel Numbering**
  - **SHA-256 (Default)**: 256-bit `crypto.getRandomValues()` seed + `crypto.subtle.digest('SHA-256', ...)` over `[seqno (4B LE) || randomSeed (32B) || SHA256(ownerId) (32B)]`.
  - **RIPEMD-160 (Big Deal 2.0 compatible)**: 160-bit `crypto.getRandomValues()` seed + `@noble/hashes` RIPEMD-160, matching Big Deal 2.0's PRNG and Gödel mapping byte-for-byte.
  - Exact 96-bit Gödel decoding with rejection sampling against $\binom{52}{13}\binom{39}{13}\binom{26}{13}$.
- **Split Tournament Identity**
  - Separate **Event / Tournament Name** (PDF header & PBN `[Event]`) and **Session / Round / Section** (PDF sub-header), persisted in `localStorage` and combined as `Event | Session` into the hash identity.
  - Auto-generates the output filename prefix from Event & Session (with manual override support).
- **Output Formats**
  - **DUP (`.dup`)**: Jannersten Duplimate binary format (`156` bytes/board), with optional `dupblind` mode.
  - **DLM (`.dlm`)**: New Duplimate ASCII format with XOR checksums and 99-board padding, with optional `dlmblind` (`Status=Sealed`) mode.
  - **PBN 2.1 (`.pbn`)**: Portable Bridge Notation with optional `[OptimumScore]` and `[OptimumResultTable]` double-dummy tags.
  - **PDF (`.pdf`)**: Vector PDF hand records rendered client-side with `pdf-lib`:
    - Portrait **A4** or **US Letter**
    - Multi-page layout selector (`Auto` or `1–4` target pages, plus manual `2–4` columns × `1–7` rows override)
    - 4-color vector suit pips (`♠` `♥` `♦` `♣`), HCP compass diamond, `N S` / `E W` makeable trick tables with best side scores, and `Opt. res.` par score.
  - Single format downloads directly; multiple formats bundle into a `.zip` archive.
- **WebAssembly Double-Dummy Solver**
  - Runs Bo Haglund & Søren Hein's DDS (via `bridge-dds`) inside a dedicated ES module Web Worker with live per-board progress.

## Development

Requires Node.js 20+ (tested on Node 24).

```bash
npm install
npm run dev
```

> **Note:** Web Crypto `crypto.subtle` (used for SHA-256) requires a secure context (`https://`, `http://localhost`, or `http://127.0.0.1`).

## Testing & Build

```bash
npm test       # Run Vitest unit & parity tests
npm run typecheck
npm run build  # Outputs static bundle to dist/
```

## Credits & Licenses

- **Big Deal Web** is licensed under the **Apache License, Version 2.0** (see [`LICENSE`](LICENSE)).
- Inspired by and format-compatible with **Big Deal** by Hans van Staveren ([hansvanstaveren/BigDeal](https://github.com/hansvanstaveren/BigDeal)).
- Double-dummy analysis powered by **[`bridge-dds`](https://github.com/bookchris/bridge-dds-js)** / **[DDS](https://github.com/dds-bridge/dds)** by Bo Haglund and Søren Hein (Apache-2.0).
- PDF generation powered by **[`pdf-lib`](https://github.com/Hopding/pdf-lib)** (MIT).
- RIPEMD-160 implementation from **[`@noble/hashes`](https://github.com/paulmillr/noble-hashes)** by Paul Miller (MIT).
