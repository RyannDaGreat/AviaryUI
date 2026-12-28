# Field Notes

A small static website: the journal of a (fictional) summer at Halvorsen Station, a research station in Antarctica.
It is plain HTML, CSS and JavaScript, with no build step and no libraries. The site is open in the **live preview**;
click an entry to read it.

## What is in here

| Path | What it is |
| --- | --- |
| `index.html` | Home page: introduction, illustration, list of journal entries |
| `post.html` | One entry. `post.html#arrival` shows `posts/arrival.md` |
| `about.html` | About the station and the team |
| `css/site.css` | All the styles. Colours, fonts and spacing are variables at the top; dark mode follows your system setting |
| `js/site.js` | Loads `posts/index.json`, builds the entry list, and renders an entry with previous / next links |
| `js/markdown.js` | A small Markdown-to-HTML converter, written by hand (about 100 lines) |
| `posts/index.json` | The list of entries: slug, title, date, tag, summary |
| `posts/*.md` | The entries, in Markdown |
| `img/cape-ardent.svg` | The illustration, drawn as an SVG file |

## The Markdown converter

`js/markdown.js` handles the parts of Markdown these posts use:

- `# headings` (they get ids, so `post.html#...` links to a section work)
- paragraphs, `**bold**`, `*italic*` and `` `code` ``
- `[links](about.html)` and `![images](img/cape-ardent.svg)`; an image on its own line becomes a figure with a caption
- `-` and `1.` lists, `>` quotes, `---` rules and fenced code blocks

Any HTML inside a post is escaped, so a post can never run a script.

## Add an entry

1. Create `posts/my-entry.md` and write it in Markdown.
2. Add it to `posts/index.json`:

   ```json
   {"slug": "my-entry", "title": "My Entry", "date": "2026-03-01", "tag": "Notes", "summary": "One sentence."}
   ```

3. Save. The live preview reloads and the new entry appears at the top of the list.

## Things to try

- Change `--accent` in `css/site.css` and watch every link and highlight follow.
- Switch your system to dark mode: the site has its own dark palette.
- Open this file's Markdown preview and the live preview side by side, and edit a post.
