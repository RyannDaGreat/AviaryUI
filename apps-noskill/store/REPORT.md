# Penguin Store: report

A static storefront demo built with Vite + Svelte 5 + three.js. Everything is bundled (no CDN, no web fonts, no network calls at runtime). `vite.config.js` uses `base: './'` and builds to `./dist`, so the folder can be served from any subfolder (verified, see Testing).

Run it: `npm install`, then `npx vite build` and serve `dist/` (or `npx vite --host 0.0.0.0 --port 49570 --strictPort` for development).

## What the app does

**Start screen and Demos menu.** The start screen has cards for the three built-in demo stores. The same stores are in the **Demos** menu in the header, which also has *Load a catalogue file* and *Reset to built-in demos*. A "Penguin Suite" link (`href="../../"`) is in the header and the footer.

**The three demo stores** (all names, products, copy and reviews are invented; imagery is procedural):

| Store | Theme | Products |
|---|---|---|
| **Cairnfell Outfitters**: outdoor gear | sans-serif, signal orange on deep navy, mountain backdrops | 12 (tents, packs, sleeping bag, stove, lantern, headlamp, poles, compass, bottle, mug) |
| **Ember & Oak Coffee Roasters**: coffee | serif, terracotta on cream/brown, steam and window backdrops | 12 (four single-origin/decaf bags, dripper, kettle, grinder, scale, tasting box, tin, mug, tumbler) |
| **Waveform Works**: synthesizers | monospace, electric teal on indigo, retro-grid backdrops | 13 (two keyboards, two desktop synths, drum machine, delay and fuzz pedals, two modular modules, headphones, monitors, patch cables, mixer) |

Each store has its own cart, promo codes (shown as hints in the cart), free-shipping threshold and brands (3–4 invented brands per store). One product per store is entirely sold out; several variants are low or sold out.

**Catalogue.** Typo-tolerant search (word, substring, tag, colour and one-typo/transposition matching) with highlighting and live suggestions, faceted filters with live counts (category, brand, price range with presets, colour, size, rating, in stock, on sale), eight sort orders, grid/list view, removable filter chips, and a responsive filter drawer on small screens. Cards swap to a second image on hover and recolour when you hover a colour dot.

**Product pages.** Image gallery (rendered stills, thumbnails, arrow keys) plus an **interactive 3D view** (three.js, orbit/zoom/pan, auto-rotate, wireframe, reset, PNG snapshot). The 3D model recolours with the chosen colour variant. Colour and size variants with per-variant stock (sold-out sizes struck through, "only N left"), quantity stepper, add to cart, wishlist, tabs for details/specs/reviews/shipping, related products and recently viewed. Reviews are **clearly labelled sample content** (deterministically generated per product); you can write your own, stored locally.

**Wishlist, cart, checkout.** Wishlist across stores. Cart with quantities, stock checks, "save for later", promo codes (percentage, amount with minimum, free shipping), free-shipping progress bar, a shipping estimator (country, method, delivery date range, tax at invented demo rates). Checkout is a three-step flow (details, delivery, review) with a permanent "DEMO" banner. It asks for **no payment details and no passwords** (an e2e check asserts there are no card or password inputs). It ends in a confirmation page where the **receipt downloads as `.txt` or `.html`**. Orders are kept in the browser and listed in **Order history** (details, re-download receipt, buy again, remove).

**Admin mode** (toggle with the slider icon or `A`): edit buttons on cards and product pages, and an admin page per store with inline price editing, a product editor (name, brand, category, tags, description, highlights, specs, price/was-price, weight, colours with colour pickers, sizes and per-size price multipliers, a per-variant stock table, 3D model shape, backdrop colours, image list with reorder/remove/add rendered view/**upload your own image**), duplicate/delete, store settings (name, tagline, headline, colours, free-shipping threshold), promo-code editor and "create a new store". **Save catalogue** / **Save this store only** / **Load catalogue** write and read a JSON file (uploaded images are embedded); loading merges stores by id and is undoable. Dragging a catalogue `.json` onto the window also loads it.

**Undo / redo** (`Ctrl+Z`, `Ctrl+Shift+Z` / `Ctrl+Y`, plus header buttons whose tooltips name the action) cover every cart edit, wishlist change, promo code and all admin edits (including loading a catalogue and resetting). Placing an order clears the history.

**Keyboard shortcuts** (press `?`): `/` search, `D` demos, `C` cart, `W` wishlist, `O` orders, `A` admin, `F` filters, `G` grid/list, `[` `]` sort, `X` clear filters, `←` `→` gallery, `3` 3D view, `R` rotate, `B` add to cart, `H` wishlist, `E` edit, `N` new product, `Ctrl+S` / `Ctrl+O` save/load catalogue (admin).

**Saving to and loading from the computer.** The File System Access API is used when it exists *and* the page is a secure context. Otherwise the app falls back to a download link plus a file input. Over plain http from a LAN IP the browser hides the picker, so the app says so, in the keyboard dialog, the admin panel and the start screen, and in a toast after each save with a "Download again" link. Cancelled saves and loads, invalid files, quota errors and blocked storage all show a visible message; nothing fails silently. No WebGL → vector posters and a message instead of the 3D view.

## Tests

Puppeteer (headless Chrome with `--no-sandbox --use-angle=swiftshader --enable-unsafe-swiftshader`, at most two browsers at a time, always closed) drives the **built** app served by `vite preview` on port 49570. Scripts are in `tools/`:

- `tools/e2e.mjs`: 23 user-level steps: start screen and Penguin Suite link; Demos menu; for each of the three demos the catalogue (every card's image must render, none broken) and a product page with the 3D view (canvas present); typo search, empty state; category/price/sort/in-stock facets, shortcuts, list view; mobile filter drawer; variants, add to cart, wishlist, writing a review; sold-out product disables purchase; cart quantity, bad and good promo, shipping estimate, undo and redo; checkout validation, no payment/password inputs, order placement, **receipt download (txt and html, content checked)**, order history; wishlist remove and undo; admin price/name edits, add product, undo/redo; image upload and price visible on storefront; **save catalogue, reset, load it back, and a malformed file produces an error toast**; shortcuts dialog; dark mode; persistence across reload.
- Run twice: against `http://localhost:49570/` (secure context; the native pickers are stubbed because headless Chrome cannot show dialogs, which exercises the File System Access code path) and against the **LAN address `http://<lan-ip>:49570/`** (insecure context; real downloads and a real file chooser exercise the fallback path).
- `tools/subfolder.mjs`: serves `dist/` at `http://test.invalid/apps/penguin/store/` through request interception, confirms the app loads, the 3D view works, no request leaves that prefix, and the Penguin Suite link resolves to `/apps/`.
- Screenshots were reviewed and drove fixes (state mutation during render, toast placement, sort by displayed price, typo search, mobile header, preset price labels, and more).
- `npx vite build` completes with no warnings (Svelte deprecations were fixed rather than silenced).

## Known gaps

- Reviews, ratings and "helpful" counts are generated sample data, not editable in admin (only your own reviews can be added or deleted).
- 3D models are stylised procedural builds, not photo-real. The tent and sleeping bag are the weakest. Product stills are rendered from the same models on first view, so the first visit to a long catalogue shows brief shimmer placeholders; on a slow software-GL machine this takes a few seconds.
- Catalogue storage is `localStorage` (about 5 MB): lots of uploaded images will hit the quota (a visible banner appears; saving to a file is the escape hatch). Uploaded images are downscaled to 900 px.
- Stock is decremented when a demo order is placed, but there is no multi-tab or multi-user sync.
- Receipts are `.txt`/`.html` (and printable), not PDF. Shipping and tax numbers are invented formulas.
- Only USD is supported; the store language is English only.
- Accessibility is reasonable (labels, focus rings, dialog focus trapping, keyboard use, reduced-motion) but has not been audited with a screen reader.

## Design choices

- **A neutral "shell" around coloured shops.** The header, footer and demo bar are fixed deep navy with a penguin-beak orange accent, so it always reads as one product ("Penguin Store"). Each store then sets its own accent, deep colour, font stack and backdrop motif through CSS variables, so the three shops feel like different brands without three separate codebases. The store tab strip makes switching one click.
- **Product images are rendered, not drawn twice.** One procedural model per product kind (26 kinds) drives both the gallery stills (an offscreen WebGL renderer, cached and queued) and the interactive 3D view, so the photos and the 3D view always match and recolour with the variant. Each still sits on a procedural SVG backdrop (mountains, steamy window, synth grid) that changes per view, which is cheap, themeable per store and editable in admin without re-rendering.
- **Honesty about "demo" everywhere.** A yellow demo bar on every page, a dashed banner in checkout, "Sample review" badges, "imaginary" totals and the receipt header all say it is not real. No input collects payment data.
- **Admin edits go through one undoable action layer.** Cart, wishlist and catalogue snapshots are diffed per action, so undo/redo is uniform and labelled in the tooltip and toast.
- **Hash routing and relative URLs** so it works from any subfolder, over `file`-like static hosting, and from a LAN IP with no server config.
- **Plain system font stacks.** Nothing is fetched; serif and monospace stacks give the coffee and synth shops character at zero cost.
- **Layout.** A sticky two-level header keeps search, cart and tools reachable. Catalogue uses a left facet rail on desktop and a slide-in drawer on mobile. The product page keeps the gallery sticky beside the buy box. Toasts sit at the top right, below the header, so they never cover the main call-to-action buttons.
