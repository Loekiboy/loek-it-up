#!/bin/sh
# Kopieert de oefen-subsites (Duits, Frans, Latijn, Engels, Grieks) van de
# website in de app-bundle, zodat ze offline werken in het tabblad Oefeningen.
# De rest van de app is native SwiftUI.
# Wordt door Xcode aangeroepen als build-stap ("Kopieer website").
set -eu

SITE="${SRCROOT}/.."
DEST="${TARGET_BUILD_DIR}/${UNLOCALIZED_RESOURCES_FOLDER_PATH}/Web"

mkdir -p "$DEST"
cd "$SITE"

rsync -a --delete \
  --exclude '.DS_Store' \
  --exclude 'loek-expressies' \
  --exclude 'fav_old.png' \
  styles.css fonts images \
  aoristus du en fa la \
  "$DEST/"

echo "Website gekopieerd naar $DEST"
