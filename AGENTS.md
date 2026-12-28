# Penguin Suite

A suite of separately built static web apps (Aviary UI style, Svelte 5) behind one hub page, deployed to GitHub Pages by CI.

Before planning or changing files, read `README.md` (setup, build, run, test, deploy, glossary), then `agents/systems-map.md` (which system owns each concept in Penguin Voxel), `agents/brief.md` (the brief every app agent was given) and `agents/HANDOFF.md` (a snapshot of the development state when this source was made public).

- `hub/` — the hub app (a preview card per app, links).
- `apps/<id>/` — one Vite + Svelte project per app. `apps-noskill/<id>/` — the control group (built with no style guidance).
- `skill/` — a vendored snapshot of the `aviary-ui-style` skill under test.
- `scripts/` — every build, run, test and preview tool. Build, run and test only through them (they use the pinned Node from `.nvmrc`).
- `docs/` — build output, git-ignored. CI builds and deploys it; never commit it.
- No absolute paths and nothing that depends on one machine: everything is relative to the repo root.
- Block and item ids of Penguin Voxel are append-only (saved worlds store raw ids): add at the end, never reorder or remove.
