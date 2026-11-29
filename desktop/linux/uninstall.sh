#!/usr/bin/env bash
set -euo pipefail

rm -f "$HOME/.local/bin/guru-music"
rm -f "$HOME/.local/share/icons/hicolor/256x256/apps/guru-music.png"
rm -f "$HOME/.local/share/applications/guru-music.desktop"

echo "Guru Music uninstalled from local user menus."
