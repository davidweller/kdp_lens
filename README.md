# KDP Research Assistant

Chrome extension (Manifest V3) that overlays market research signals on Amazon UK and US book search results.

## Development

```bash
npm install
node scripts/generate-icons.mjs
npm run dev
```

Load `dist` as an unpacked extension in `chrome://extensions`.

## Scripts

- `npm run dev` — Vite dev build with HMR
- `npm run build` — Production build
- `npm test` — Vitest unit tests

## Structure

See [KDP_Research_Extension_PRD_v2.md](KDP_Research_Extension_PRD_v2.md) for full specification.
