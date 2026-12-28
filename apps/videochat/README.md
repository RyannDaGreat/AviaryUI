# Penguin Call

Peer-to-peer video chat. Svelte 5 + Vite, Aviary UI style. Rooms are links (`#room-name`). No server of ours: peers
find each other through public Nostr relays (Trystero) and talk over WebRTC.

Dev: `npm install`, then `npx vite --host 0.0.0.0 --port 49360 --strictPort`. Build: `npx vite build` (writes `../../docs/videochat`).

**Real calls need https or localhost.** Trystero uses `crypto.subtle`, and cameras need a secure context. On plain
http the app says so and keeps Join disabled; "Solo preview" still works (synthetic penguins).

## URL parameters (for checks and links)

| Parameter | Values |
|---|---|
| `view` | `lobby`, `prejoin`, `call` |
| `theme` | `light`, `dark` |
| `family` | colour family (`nocturne`, `whiteboard`, `graphite`, `tide`, `sandstone`) |
| `demo` | `solo`, `room`, `tabs` |
| `name` | display name |
| `join=1` | skip the pre-join screen |
| `relays` | comma list of `wss://` relays instead of the defaults |
| `panel` | `chat`, `people`, `guide` |

## Source map

- `src/lib/transport-real.js` (Trystero) and `transport-demo.js` (synthetic penguins) share one interface; `call.svelte.js` is the call store.
- `layout.js` shelf-packs tiles; `stats.js` reads WebRTC stats (direct vs relay, bytes); `recorder.js` records the stage to WebM; `blur.js` is MediaPipe background blur (lazy chunk, model and wasm in `public/mediapipe/`).
- `app-commands.js` registers every command once for the palette, the shortcut bar and the key handler.

## Changes to the Aviary kit copy (`src/aviary/`)

- `svelte/Dropdown.svelte`: new `up` prop (menu opens above the trigger, sharing the line); Escape now calls `stopPropagation`.
- `svelte/Modal.svelte`: Escape is ignored while a dropdown inside the dialog is open, so Escape closes only the menu.
- Icons: `vite.config.js` has a `virtual:icons` plugin that bundles only the `mdi:` icons named as literals in `src/`; an unknown name fails the build.

## Decisions

- Trystero pinned at 0.26.0; appId `PenguinSuite-call`; same TURN server as the original video chat. Do not go back to 0.25.x: in 0.25.3 a joiner could not connect to anyone who had been in the room for more than 57 s. Trystero keeps a pool of ready offers; one older than 57 s is refreshed by rolling it back, and Chromium then builds an offer with no `m=` section (an empty SDP). The joiner answers it, gathers no ICE candidates, and both sides time out with "could not connect to peer ... after exchanging SDP". 0.26.0 only rolls back when a remote description exists. Check with `agents/.scratchpad/callfix/` (`repro-rollback.cjs`, `harness.cjs`) and `agents/reports/callfix.md`.
- Svelte pinned at 5.61.0 (the kit warns on 5.62+).
- "Search again" saves a resume marker in sessionStorage and reloads, which re-runs peer discovery.
- A page that has held a real call reloads when it joins a second one (same resume marker; `pageHeldRealCall` in `call.svelte.js`, `reloadForFreshJoin` in `flow.svelte.js`). Leaving a call and joining again in the same page stalled about 1 time in 5 on a busy machine (9 of 42 runs): the new connections never start gathering candidates, and the call recovers only after 25 s or more. A fresh page did not stall in 24 of 24 rejoins. The solo preview never reloads.
- Undo/redo: the app has no editable documents. Only the native undo of the text fields exists.
- Recording mixes the audio of everyone in the call, including people who join after it started (`addAudio`). A recording stopped before its first chunk is reported and not saved.
- A tile video is given its stream once. Assigning the same stream again restarts the video, so `Tile.svelte` compares first.
- A new screen share cancels an earlier "show everyone" choice, so the shared screen is large again.

## Checking

Scripts are in `agents/.scratchpad/videochat/` (`twopeer.cjs` two real browsers in one room, `features.cjs` solo demo, `insecure.cjs` LAN http, `guide.cjs`, `doctests.mjs`).
