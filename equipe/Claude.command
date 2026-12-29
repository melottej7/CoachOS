#!/bin/zsh
# Double-clic : ouvre la conversation « Claude · Pilotage et développement » de CoachOS dans Paseo.
cd "$(dirname "$0")/.." || exit 1
exec /Applications/Paseo.app/Contents/Resources/bin/paseo agent open a77ad1b7-4cb4-45e3-893f-910406c2422f
