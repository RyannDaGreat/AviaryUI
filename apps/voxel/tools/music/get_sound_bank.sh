#!/bin/bash
# Downloads the sound bank the composition renderer plays instruments with (GeneralUser GS, a free GM SoundFont, 30 MB). It is a build tool: it is never shipped, only the rendered opus is.
set -euo pipefail
ROOT=$(git rev-parse --show-toplevel)
DEST="$ROOT/agents/.scratchpad/music/sound_bank"
mkdir -p "$DEST"
curl -fL --progress-bar -o "$DEST/GeneralUser-GS.sf2" "https://github.com/mrbumpy409/GeneralUser-GS/raw/main/GeneralUser-GS.sf2"
ls -la "$DEST"
