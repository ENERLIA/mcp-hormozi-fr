#!/bin/sh
# Télécharge le corpus de transcriptions MoreMozi publié par poseljacob/ask-hormozi,
# à une version figée, et n'en garde que les passages horodatés et la notice.
# Le corpus n'est pas versionné dans ce dépôt : voir NOTICE.md.
set -eu

VERSION="${CORPUS_VERSION:-c3380be116ee134c029038d7a785a1e34f5d07a7}"
DESTINATION="${1:-corpus-source}"

rm -rf "$DESTINATION"
mkdir -p "$DESTINATION"
curl -fsSL "https://codeload.github.com/poseljacob/ask-hormozi/tar.gz/$VERSION" \
  | tar -xz -C "$DESTINATION" --strip-components=2 \
      "ask-hormozi-$VERSION/corpus/segments" "ask-hormozi-$VERSION/corpus/NOTICE.md"

echo "Corpus $VERSION extrait dans $DESTINATION ($(find "$DESTINATION/segments" -name '*.md' | wc -l | tr -d ' ') passages)"
