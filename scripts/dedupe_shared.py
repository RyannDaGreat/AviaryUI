"""
Command. Keep ONE copy of every big file that many apps ship byte-for-byte, so the published site stays under the host's size cap.

Why: every app is built alone and bundles its own copy of the UI kit fonts (Futura PT, about 0.4 MB, in 41 apps) and the
Caveat/Inter webfonts. A file is moved to <root>/shared-assets/ only when ALL of these hold, so no app can break:
  - at least two files with identical bytes, each at least MIN_BYTES;
  - the same file name everywhere (vite puts a content hash in the name, so the same name means the same bytes);
  - every text file that names it (css, js, html, json, mjs; searched in the whole tree) is a .css file next to it that
    uses it as `url(./name)` / `url("name")` / `url('./name')`: the one form that can be rewritten safely, relative to the css file.
Anything else (a js `new URL(...)`, a json catalogue, an emulated game folder) is left alone and listed as skipped.
Idempotent: run it again after any rebuild; it only touches what is still duplicated. Run by publish_prep.py on the site copy, and by hand on docs/.

Usage: python3 scripts/dedupe_shared.py <root> [--dry_run]
"""
import hashlib
import os
import re
from collections import defaultdict
from pathlib import Path

import fire

MIN_BYTES = 20_000  # below this the saving is not worth a rewritten css file
SHARED_DIR = "shared-assets"
TEXT_SUFFIXES = {".css", ".js", ".mjs", ".html", ".json"}
SKIP_PREFIXES = ("arcade/games/", "fonts/data/")  # games mirror the original host's folders (urls are fixed); fonts/data is read through catalogue.json


def sha1(path: Path) -> str:
    """Query. Hex sha1 of a file's bytes."""
    return hashlib.sha1(path.read_bytes()).hexdigest()


def url_pattern(name: str) -> re.Pattern:
    """
    Pure function. Regex matching css `url(` + optional quote + optional `./` + name + optional quote + `)`; group 1 is everything before the name.

    Examples:
        >>> bool(url_pattern("a-1.ttf").search("src:url(./a-1.ttf) format(x)"))
        True
        >>> bool(url_pattern("a-1.ttf").search("src:url('a-1.ttf')"))
        True
        >>> bool(url_pattern("a-1.ttf").search("src:url(./sub/a-1.ttf)"))
        False
    """
    return re.compile(r"(url\(\s*[\"']?(?:\./)?)" + re.escape(name) + r"(?=[\"']?\s*\))")


def duplicate_groups(root: Path) -> dict[str, list[Path]]:
    """Query. {sha1: files} for every group of at least two identical files of at least MIN_BYTES outside SKIP_PREFIXES and the shared folder."""
    by_size = defaultdict(list)
    for top in sorted(root.iterdir()):
        if top.name == SHARED_DIR or not top.is_dir():
            continue
        for path in top.rglob("*"):
            if not path.relative_to(root).as_posix().startswith(SKIP_PREFIXES) and path.is_file() and not path.is_symlink() and path.stat().st_size >= MIN_BYTES and path.suffix not in TEXT_SUFFIXES:
                by_size[path.stat().st_size].append(path)
    groups = defaultdict(list)
    for paths in by_size.values():
        if len(paths) > 1:
            for path in paths:
                groups[sha1(path)].append(path)
    return {digest: paths for digest, paths in groups.items() if len(paths) > 1}


def text_files(root: Path) -> list[Path]:
    """Query. Every text file under root (suffix in TEXT_SUFFIXES), including those of skipped apps."""
    return [p for p in root.rglob("*") if p.is_file() and p.suffix in TEXT_SUFFIXES]


def dedupe(root: str, dry_run: bool = False) -> None:
    """
    Command. Moves qualifying duplicates of root into root/shared-assets and rewrites the css that names them (see module docstring).

    Args:
        root: a docs-like folder (docs/ or the publish copy of it)
        dry_run: only print what would change
    """
    root = Path(root).resolve()
    texts = text_files(root)
    contents = {p: p.read_text("utf8", errors="surrogateescape") for p in texts}
    saved = 0
    for digest, paths in sorted(duplicate_groups(root).items(), key=lambda item: -item[1][0].stat().st_size):
        names = {p.name for p in paths}
        if len(names) != 1:
            print("skip (different names):", sorted(str(p.relative_to(root)) for p in paths)[:3])
            continue
        name = names.pop()
        users = [p for p, text in contents.items() if name in text]
        pattern = url_pattern(name)
        bad = [u for u in users if u.suffix != ".css" or u.parent not in {p.parent for p in paths} or len(pattern.findall(contents[u])) != contents[u].count(name)]
        if bad or not users:
            print(f"skip {name}: named by {[str(u.relative_to(root)) for u in bad][:2] or 'nothing'}")
            continue
        shared = root / SHARED_DIR / name
        if shared.exists() and sha1(shared) != digest:
            raise RuntimeError(f"{shared} exists with other bytes")
        size = paths[0].stat().st_size
        print(f"share {name}: {len(paths)} copies x {size} bytes")
        saved += size * (len(paths) - 1)
        if dry_run:
            continue
        shared.parent.mkdir(exist_ok=True)
        if not shared.exists():
            shared.write_bytes(paths[0].read_bytes())
        for css in users:
            rel = os.path.relpath(shared, css.parent).replace(os.sep, "/")
            contents[css] = pattern.sub(lambda m: m.group(1) + rel, contents[css])
            css.write_text(contents[css], "utf8", errors="surrogateescape")
        for path in paths:
            path.unlink()
    print(f"dedupe_shared: {saved / 1e6:.1f} MB {'would be ' if dry_run else ''}saved in {root}")


if __name__ == "__main__":
    fire.Fire(dedupe)
