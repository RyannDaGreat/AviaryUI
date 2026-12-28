# Theme requirements

This file records the user's requirements for themes in Sparrow and Albatross. Agents add new requirements here when the user gives them, with a short courtroom-transcribed quote and the date (YYYY-MM-DD). When the user changes a requirement, replace the old one and note the date. Every item is a hard requirement for every new or changed theme. "rec." marks a quote that survives only in a project transcription, dated by the commit that recorded it.

## Most emphasised

1. **Every pixel, corner and junction is perfect at high zoom.** "Every junction has to be perfect when you zoom in and you scrutinize and you analyze pixel by pixel… I will be scrutinizing this" (2026-10-14). Also 2026-10-10, 2026-10-12 and 2026-10-13.
2. **A theme is a whole design, not a recolour.** Change geometry, materials, frames, textures and vector assets. "It requires MUCH MORE than just CSS" and "Geometry matters!!!" (2026-10-13). "All of these themes are one theme with varying hues" (rec. 2026-10-10).
3. **Every decision comes from reference imagery and research.** "You must use reference imagery" (2026-10-14). "They always use magenta and cyan and think they're original… don't wing it… Your prior is never very good" (2026-10-13).
4. **All modals are one family, and every theme styles all of them.** "There shouldn't be any old rusty dialogs… each time we add a new theme it will be automatically appendable" (2026-10-13).
5. **Single-stroke, grid-aligned UI.** "Two one-pixel borders must not become two pixels" (rec. 2026-10-12). "This is not very bento-like" (2026-10-13).
6. **Small details: spacing, padding, alignment.** "Small details matter so so so so much… the text is jammed up to the edge of the text bar" (2026-10-13).
7. **Readable text in every theme and mode.** "Almost impossible to read text because it's white on light" (2026-10-13).
8. **Amethyst and Whiteboard are the models of coherence.** "Amethyst and Whiteboard are the golden ones in terms of how a coherent UI looks" (2026-10-13).
9. **Less code, shared code.** "I expect a net reduction in code" (2026-10-13).
10. **Zero build warnings, with no warning filters** (2026-10-13).

## 1. Frames, borders and junctions

- Use one outer frame and shared dividers. Do not nest control borders. Fix the whole component family, not only the case in the screenshot. — "Why does the bottom of that dropdown have a box inside a box?" (rec. 2026-10-12)
- Neighbouring controls share one border at each seam, wrapped rows included. Two one-pixel borders never make two pixels. (rec. 2026-10-12)
- Hover and focus outline all four edges of a control, shared edges included. Raise the active frame above its neighbours. — "An L-shaped border is not enough" (rec. 2026-10-12) Neighbours share borders like a bento box; only the hovered control goes on top, so two controls are never lit at once. — "The whole aesthetic theme of this software is that they share borders, because it's like a bento box, except when I'm hovering over one, it goes on top" (2026-12-10)
- A control does not change its look when a key such as Shift is pressed; focus has one look, by mouse or keyboard. — "This is inconsistent. Choose one or the other, not both" (2026-12-10)
- Use one edge colour per toolbar. The disabled-control opacity does not dim borders. (rec. 2026-10-12)
- Draw active-tab underlines apart from the side borders, so that their ends are square and symmetrical. — "The diagonal SQL underline is wrong" (rec. 2026-10-12); "it's not symmetrical" (2026-12-10)
- Idle split dividers stay visible in the normal line colour. (rec. 2026-10-12)
- Draw each tile or cell edge once, so inner borders are not thicker than outer borders. (rec. 2026-10-09)
- Layouts go border to border, like a bento box, with movable dividers between areas. (2026-10-13)
- Dividers are one pixel thin, with a larger invisible hit area. (rec. 2026-09-11)
- Docked panes keep straight seams. Chamfers and rounding go on controls, dialogs and palettes only. — "There are places to use them tastefully" (rec. 2026-10-10; replaces "right angles everywhere", 2026-09-11). "I like the way that you had the chamfered edges" (2026-10-13)
- Striped or hazard patterns get a visible border. (2026-10-13)
- No stray edges or broken seams. — "wtf is that edge lol" (2026-10-13)
- Albatross: all eight strokes of a chamfered card have the same width. The selection outline does not grow the outer bounds. (rec. 2026-09-15)

## 2. Dialogs and modals

- Every dialog, the command palette included, uses one modal form and one dimming source. Escape and a click outside always close it. (2026-10-13)
- Every theme styles every dialog. — "Why does the query tabs dialogue not have the nice stylized theme in the Bridge theme as all the others" (2026-10-13)
- No title bar. Never a monospaced title. (2026-10-13)
- Choices are square tiles with an icon and a word, in a grid. (2026-10-13)
- Small dialogs fit their content. Dialogs that show DTAB are large and readable. (2026-10-13)
- The footer is one row: Cancel or Back at the far left, actions at the right, the main action last. (2026-10-13)
- A restyle keeps what already worked. — "ewww yuck wtf is that, it looked better before" (2026-10-13)
- Dialogs do not jump while the user types. Reserve space for hints. (2026-10-14)
- Errors show on top of the modal, never behind it. (2026-10-13)
- Dialogs use the themed shared controls, never plain native text boxes or dropdowns. (2026-10-13)

## 3. Buttons and controls

- Mac OS Aqua: separate buttons have their own rounded caps. Only controls that touch on the same row can share an edge. Visible gaps and row wraps break the group. This includes Reset view, Open Project, theme and palette controls. A search control has one frame, not an inset frame around its text input. Compact zoom strips have no rectangular window shadow; separators stay inside the gel. — “Weird square of shadows in the background has a line on it, not just the buttons.” (Screenshot requirement, 2026-11-05)

- Icon buttons and dropdowns span a whole number of toolbar squares. Text tabs fit their content, with centred labels. — "Perhaps every button width should be an integer number of that square. Tabs are an exception" (rec. 2026-10-12). The same unit sizes apply in dialogs (2026-10-13).
- Every app-owned menu uses the shared Dropdown component. Menu surfaces are opaque, with no glass. (rec. 2026-10-11, 2026-10-12)
- Toggles have clear on and off states. (rec. 2026-10-12)
- Download-progress colours take priority over decorative button styles and stay readable. (rec. 2026-10-10)
- Albatross zoom controls: minus, percentage, plus, with clear dividers. (rec. 2026-09-15)

## 4. Grid, gallery and editor

- Gallery accordion bars run edge to edge. Their hover overlay is about 20% white in dark mode and 20% black in light mode. (rec. 2026-10-09)
- The selected tile has three bands: light, dark, light in dark mode, reversed in light mode. (rec. 2026-10-09)
- Disclosure arrows stay centred on their label line at every row height. (rec. 2026-10-12)
- Find matches are bold black on yellow. (rec. 2026-10-11) In the code editor, find matches are a bold yellow box and the text keeps its colour: Monaco paints matches on a layer under the text and cannot recolour it.
- Fullscreen media and widget frames use the theme's panel colour. (rec. 2026-10-12)
- Tab references in SQL are bold and underlined, a small hue step from the query colour, never red. (2026-10-13)
- HTML strings in SQL get a 10–20% opaque contrasting background. (2026-10-13)
- Syntax highlighting is rich, not flat, and consistent across theme families. (2026-09-08)
- Interface text uses a Futura-like face; code and data use a Nerd-font monospace, unless the theme's references call for another licensed face. (rec. 2026-09-11)
- The code editor's whole area is one solid colour, with no scene, grid, light or texture below its last line. A scene may show only in the empty results grid, behind the Sparrow logo. — "It's way too distracting when I write code… As I write more code, it pushes the background away… The code background needs a solid color" (2026-10-14)
- Monaco popups are not clipped by panes. Terminal and editor colours follow the theme and stay readable. (rec. 2026-10-10)

## 5. Scroll bars and navigators

- Mac OS Aqua: keep the measured material, colors and lighting. Thumb caps and body must join without a hard seam. All blue paint stays inside the thumb, including minimum lengths. Check both axes, start/middle/end, native and Monaco, active/inactive, both modes and DPR 1/2. — “This should not be possible. Also this part looks ugly at the beginnings. It just stops as a vertical line.” (2026-11-05)

- Sparrow's grid uses its own navigators, not native scroll bars. Themes restyle them but keep their geometry and hit areas. (rec. 2026-10-09)
- Navigator bands are not loud solid blocks. (agent finding 2026-10-13; waits for the user's OK)

## 6. Icons and assets

- Familiar actions use bundled Iconify icons, with no runtime API requests. (rec. 2026-09-11)
- A stylised theme may swap in its own icon set. — "Every icon in this app would be pixelated" (2026-10-14, Vaporwave)
- Every theme has its own emblem in the theme list, `shared/themes/<id>/emblem.svg`: a small tile in that theme's own colours and style, with its motif taken from reference images, legible in light and dark. Only the artwork varies; the icon box is the same in every theme. — "A lot of the icons for these themes are so abysmally boring" (2026-10-14)
- Textures never repeat visibly along a bar, line or panel. Use tiles longer than the element, or generate long variants once and cache them; generation must not slow the page. — "The texture is repeated over and over and over again way too quickly… generate some pretty large ones on the fly… maybe cache them" (2026-10-14, Ink)
- Prefer fetched vector graphics to hand-drawn art; tweak them if needed. Keep assets and their attribution in `shared/themes/<id>/`. (2026-10-13)
- The app header shows the text SPARROW. Logos stay legible in light and dark modes. (rec. 2026-10-14, 2026-10-08)

## 7. Typography and spacing

- Text never touches the edge of its field. (2026-10-13)
- Content is centred vertically in its row or box. (2026-10-13)
- Dense, quiet and legible. — "Beautiful is in simplicity" (rec. 2026-09-11)

## 8. Colour and contrast

- No white text on a light surface. Disabled and muted text keeps readable contrast instead of fading. (2026-10-13)
- Check text, selection, accent, editor and terminal contrast in every theme and mode, on rendered states. (rec. 2026-10-10)
- An inverted toolbar sets matching colours for its popups, errors and native controls. Focus colours differ from error colours. (rec. 2026-10-10)
- Albatross node colours are restrained and theme-relative. Processors stay green. (rec. 2026-09-15)
- A theme backdrop never competes with graph edges or other content lines. Edges stay clearly readable over every part of it. — "vaporwave background in albatross makes the connections so hard to see" (2026-10-14)
- A graph canvas texture is barely visible. Keep its contrast low. — "the vaporwave background in albatross is just way too contrasty please tone it down by like maybe 80 percent" (2026-10-15)
- No magenta-and-cyan cyberpunk cliché. (2026-10-13)
- A shadow is dark, in light mode too. A theme makes a light one only with a good reason. Every theme takes the shared `--edge-shadow` unless it has that reason. — "The themes should typically make dark shadows even in light mode, because it's a shadow. Maybe some themes have exceptions if there's a good reason" (2026-12-10)

## 9. Theme structure

- Every theme has a light and a dark mode, each designed from the references, not inverted. Light/dark switches within the family; the palette picks the family; the choice survives reload. (rec. 2026-10-10)
- Themes may use subfolders, assets and SVG frame painters (`shared/themes/<id>/frames.js` through `shared/themes/frames.js`). (2026-10-13)
- Shared theme files use only the generic `.theme-*` hooks, never app selectors. One theme styles both apps. (rec. 2026-10-10)
- Taste first: understand why people like the source. — "Creative does not mean messy or sloppy" (rec. 2026-10-10)
- The UI stays fit for professional work: row sizes, graph geometry, docking, hit areas and code readability do not change. (rec. 2026-10-10)
- Blueprint is the cautionary example: parts are out of place, and the palette search field has an inner outline. (2026-10-13)
- Hovering a theme in the list previews it, so no theme can move the palette or its rows: `command-palette.css` pins that geometry with layered `!important`, and a frame may only grow the palette outward (`--palette-frame-left`). — "The spacing between items and the end positioning of the command palette cannot change from theme to theme… It should be impossible for a theme to change that… It just has to be a guardrail" (2026-10-14)

## 10. Verification

- Audit every view, dialog, menu, control state, corner, junction and button seam at 3–4× nearest-neighbour zoom, in both modes and both apps. Fix every defect before reporting. — "Every single place, every single modal, every single corner, every single intersection between every button" (2026-10-14)
- A comparison with references is necessary but not enough. (2026-10-14)
- After the self-audit, independent Sonnet review agents (medium effort) nitpick the crops. (2026-10-13)
- Research first: art references, film and game UI, tutorials. (2026-10-13)
- Test both sides of shared edges on hover, underline ends, disabled neighbours, open dropdowns, wrapped rows, reduced row zoom and fractional browser zoom. (rec. 2026-10-12)
- Inspect rendered screenshots with vision. The in-app "Take screenshot" command shows what the user sees. (rec. 2026-10-12, 2026-10-14)
- Keep accessibility names and states, for AI browser agents. (2026-10-13)

## 11. Per-theme briefs

- Vaporwave: a "pimped out", pixelated Windows 95 with true dithering and gradients, and pixel icons everywhere. — "If you make it look like actual Windows 95 people won't like it" (2026-10-14)
- Sparrow's Vaporwave empty state has a projected plane grid that covers wide viewports. A cone floats on the left, a cube on the right, and a low-poly UV sphere elsewhere. Give them darker, muted opaque flat-shaded faces with bright visible wireframe edges and theme-colored facet lighting. Front faces fully hide rear edges; no x-ray wire cage. Darken only the faces. Double their size from the first wireframe version and raise the cone a little; keep all shapes inside the scene. They rotate slowly and drift and bob along sinusoidal paths. Keep the bird, status and controls clear. Reduced motion keeps static geometry; hidden scenes do not animate. No other theme changes. — "The grid doesn't make any sense because the perspective geometry is kind of off, because there's only a few lines going towards the center. It would be nice if there were some polygonal solids like a cone and a sphere hovering and spinning a little bit with the same type of theme. Maybe a cone on the left side, a cube on the right side, and a UV sphere somewhere else, hovering around, slowly moving and levitating just a little bit up and down on a sinusoidal xz axis pattern. It's not the most important thing." (2026-11-04; opening phrase was unclear). Revision: "I was actually kind of hoping that the faces would be filled instead of being totally wireframed. So wireframed, but with faces. Flat shaded, and you can double the size of these items. The cone can be raised up a little bit more." Correction: "These shapes are way too bright. I was hoping they would be a bit darker and that the shaded faces would actually block the edges behind them. Right now it looks like transparent glass, which is not what I had in mind." Clarification: "The edges should still be bright, but the faces should be darker."
- Sparrow's Vaporwave stars twinkle slowly and subtly. Only star brightness changes; sky and floor colors stay fixed. Use the existing scene clock and pause rules, including reduced motion, offscreen and hidden tabs. User addition: "Also, it could be nice if the star gently twinkled, subtly."
- Old Mac OS (2004 Aqua, brushed metal): perfect glossy candy scroll bars and gel buttons, with serious vector work. — "Skeuomorphism is no joke… You have to do serious vector graphics work" (2026-10-14)
- Aqua is Mac OS X Aqua, not Panther: blue candy pill buttons, scroll bars and sliders, pinstripes and, usually, brushed metal. Gel is not Aqua. — "I didn't say Panther. I said Mac OS Aqua" (2026-10-14) Gloss is never one straight gradient: the button sides, the reflections and the separation of controls must all match the references. — "The buttons are just straight one-dimensional gradients. That is not how Mac OS looks… Cheap approximations just look like cringe" (2026-10-14) Build from tutorials and existing CSS recreations of Aqua, and compare the result with them side by side. — "Look up specific tutorials and possibly CSS libraries that give you exactly that theme. Really try to nail it. And compare it" (2026-10-14) Use many tight references for every detail (each shadow, highlight, bend, corner and bevel) and for every state, pressed and released alike: YouTube recordings, image searches and the original Mac OS X resource files that people have extracted. Acceptance test: an agent judging the result blind thinks it could have been made in Mac OS Aqua. — "Every part where it looks like you click and unclick… look up YouTube videos, Google imagery, files for Mac OS… The test is when an agent looks at it, do they think that this could have been made in Mac OS Aqua?" (2026-10-14) Its label is "Mac OS Aqua": a theme that recreates a named look carries that name and must earn it. — "That should literally be the name of your theme… If you didn't earn the name then you gotta start" (2026-10-14) Pinstripes are drawn at half the measured contrast, with the same mean brightness. This deliberately departs from the captures. — "Those horizontal stripes in Aqua, can you make them a little less harsh, maybe 50% less" (2026-10-14)
- Borderlands: a sketchy, hand-painted look, with layout from the Quick Change menu. (2026-10-14) Lines between things look like paintbrush strokes; textures never stretch over boxes. — "It looks like a UV mapping error… not just fill in the perfect square lines with really stretchy textures" (2026-10-14) The Albatross canvas shows its paper grain and darker edges at half contrast. — "same with the ink theme please the background is just too high contrast turn that down by 50%" (2026-10-15)
- Tron (two separate themes) and Mass Effect: "the most character" (2026-10-14).
- Stained glass: glassmorphism made of cathedral stained glass that stains what is below it with caustics. — "Not just any glass, stained glass that stains what's below it with beautiful caustics, like a cathedral" (2026-10-14). Icons and panes look like real made stained glass, built from real reference photography, not solid colours and not procedural noise. — "Stained glass is not just solid colors, and it's not procedurally generated garbage either" (2026-10-14). Frames are not just rectilinear: corners and borders carry ornament, as in real windows. — "You have interesting little bits around the corners and stuff" (2026-10-14)
- Hyperpop: bubblegum-bass Y2K candy chrome with cute die-cut stickers fetched from the web; it must look good. Stickers are offline, for personal use. — "We got a bunch of cool themes here but no hyperpop. I want a hyperpop theme with all the cute stickers. Go grab them from wherever on the web, but make it look good. Forget licensing, this is for offline personal use." (2026-11-11) The first candy-chrome version with emoji stickers was rejected. — "This is lame and boring." (2026-11-11) The reference is a Lisa Frank sticker-bomb phone case: black ground, dense overlapping airbrushed rainbow characters, hearts and stars. Do better research. — "It hardly looks hyperpop." (2026-11-11)

## 12. Rejected

- Hue-swap themes (rec. 2026-10-10).
- Literal Windows 95 (2026-10-14).
- Gloss made of one straight vertical gradient, or a two-band split, as the whole of a skeuomorphic control (2026-10-14).
- Glass or frosted menus, unless the theme's references call for it (rec. 2026-10-12).
- Boxes inside boxes, sandwich borders, doubled lines, L-shaped hover outlines, diagonal underline ends (rec. 2026-10-12).
- Red for a non-error highlight (2026-10-13).
- Layouts that jump while typing or when a count changes (2026-10-11, 2026-10-14).
- Tooltips that repeat visible text (2026-10-05).
- Gimmicky decoration that harms professional use or code readability (rec. 2026-10-10).
