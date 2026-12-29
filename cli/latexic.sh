#!/bin/sh
# Command line version of Latexic on Linux and macOS. Run "latexic --help" to see what it can do.
self=$0
while [ -L "$self" ]; do
  link=$(readlink "$self")
  case $link in /*) self=$link ;; *) self=$(dirname "$self")/$link ;; esac
done
resources=$(cd "$(dirname "$self")/.." && pwd)
app=$resources/../latexic-app
[ -x "$app" ] || app=$resources/../MacOS/Latexic
ELECTRON_RUN_AS_NODE=1 exec "$app" "$resources/app.asar/node_modules/latexic-engine/cli/cli.mjs" "$@"
