#!/bin/sh
# Kopieert de website (de map boven ios/) in de app-bundle, zodat de app
# altijd de nieuwste versie van de site meeneemt en offline werkt.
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
  index.html app.js mobile.js confetti.js styles.css mobile.css manifest.json \
  fonts sounds images \
  aoristus du en fa la \
  "$DEST/"

echo "Website gekopieerd naar $DEST"
