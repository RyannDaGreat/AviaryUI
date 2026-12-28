# Welcome to Penguin Code

Penguin Code is a code editor that runs in your browser. Nothing is uploaded: your files live in this browser, and the
editor, the terminal, JavaScript, TypeScript and Python all run on your own computer.

It is built on the same editor as VS Code, so most of what you know already works.

## Try it in 60 seconds

1. Open `hello.js`, then press **F5**. The terminal opens and prints a greeting. It also writes `hello-js.txt`.
2. Open `hello.py` and press **F5**. Same idea, in Python.
3. Open `sandbox/index.html`. The **live preview** shows a snowy page. Click it to add penguins.
4. Edit `sandbox/style.css` (change the sky colour) and watch the preview update as you type.
5. Press **Ctrl+Shift+P** and type "theme" to change how the editor looks.

## Keyboard shortcuts

On a Mac, use **Cmd** where this table says **Ctrl**.

| Keys | What it does |
| --- | --- |
| Ctrl+P | Quick open: jump to a file by name |
| Ctrl+Shift+P | Command palette: every command in the app |
| Ctrl+S | Save |
| Ctrl+Shift+F | Search in all files |
| Ctrl+Shift+E | Show the explorer |
| Ctrl+B | Show or hide the sidebar |
| Ctrl+J | Show or hide the bottom panel |
| Ctrl+\` | Show or hide the terminal |
| Ctrl+\\ | Split the editor in two |
| Alt+W | Close the tab (Chrome keeps Ctrl+W for itself) |
| Ctrl+G | Go to a line |
| Ctrl+Shift+D | Diff: compare the open file with its saved version |
| Ctrl+Shift+V | Markdown preview (try it on this file) |
| Ctrl+K V | Live preview of the open HTML page |
| F5 | Run the open file |
| Ctrl+, | Settings |

## Open your own work

All of these are in the command palette (Ctrl+Shift+P): type "folder", "zip" or "demo".

- **Open a folder** from your computer. In browsers that can write to folders, every save goes straight to the folder
  on your disk. In other browsers the folder is copied into the browser; use "Export as zip" to get it back.
- **Open a zip**: it becomes a new project.
- **Demos**: a few small projects (a game, a website, data scripts, a tour of 40 languages).
  Each one keeps your edits until you reset it.

## The terminal

Press **Ctrl+\`**. It is a small shell with the usual commands: `ls`, `cd`, `cat`, `mkdir`, `touch`, `cp`, `mv`, `rm`,
`grep`, `find`, `tree`. Type `help` for the full list. These commands start programs:

| Command | What it does |
| --- | --- |
| `run hello.js` | Run a JavaScript, TypeScript or Python file (chosen by its extension) |
| `node` | A JavaScript prompt. `node file.js` runs a file |
| `python` | A Python prompt. `python file.py` runs a file |
| `open notes.md` | Open a file in the editor |

JavaScript runs like Node: `require`, `import`, and the `fs`, `path`, `os` and `crypto` modules work, and `fs` can change
your project files. Python is the standard library only: packages such as numpy are not available.

## Two editors at once

Press **Ctrl+\\** to split the editor. Open the same file on both sides, or keep a file on one side and its Markdown
preview or live preview on the other.

## Find things

- **Ctrl+P** finds a file by name.
- **Ctrl+Shift+F** finds text in all files.
- **Ctrl+G** jumps to a line.

## Compare

**Ctrl+Shift+D** shows what you changed since the last save, side by side.

## Preview

- **Markdown**: Ctrl+Shift+V shows a Markdown file as a page.
- **Live preview**: Ctrl+K V runs an HTML page next to your code. The page can load the CSS, scripts and images in
  your project, and it updates when you change them.

## What is in this project

| File | What it is |
| --- | --- |
| `hello.js` | A short Node-style script |
| `hello.py` | A short Python script |
| `sandbox/` | A small web page: snow, and penguins that appear where you click |
| `notes.md` | A page to scribble on |

Delete anything you like. You can get this project back any time with the "demo" command in the palette.
