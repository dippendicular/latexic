#!/bin/sh
# Latexic @VERSION@ for Linux (x86_64). Start it with: sh Latexic-@VERSION@-linux-x64.run
# Options: --dir <folder>  install somewhere else     --uninstall  remove it     --help
set -eu
if [ "$(id -u)" = 0 ]; then dir=/opt/latexic; bin=/usr/local/bin; share=/usr/local/share; else dir=$HOME/.local/share/latexic-app; bin=$HOME/.local/bin; share=$HOME/.local/share; fi
remove=
while [ $# -gt 0 ]; do
  case $1 in
    --dir) [ $# -gt 1 ] || { echo "--dir needs a folder" >&2; exit 2; }; dir=$2; shift ;;
    --uninstall) remove=1 ;;
    *) sed -n '2,3s/^# //p' "$0"; [ "$1" = --help ] && exit 0 || exit 2 ;;
  esac
  shift
done
case $dir in /*) ;; *) dir=$PWD/$dir ;; esac
desktop=$share/applications/latexic.desktop
icon=$share/icons/hicolor/512x512/apps/latexic.png

# Only ever replace or delete a folder that this installer made.
if [ -e "$dir" ] && [ ! -f "$dir/.latexic-install" ]; then echo "$dir already exists and is not a Latexic installation. Choose another folder with --dir." >&2; exit 1; fi
if [ -n "$remove" ]; then
  [ -d "$dir" ] || { echo "Latexic is not installed in $dir." >&2; exit 1; }
  rm -rf "$dir"
  rm -f "$desktop" "$icon"
  [ ! -L "$bin/latexic" ] || rm -f "$bin/latexic"
  echo "Latexic was removed. Your projects are still in ~/.config/latexic."
  exit 0
fi

[ "$(uname -m)" = x86_64 ] || { echo "This file is for x86_64 computers. Use the Docker image on this one." >&2; exit 1; }
# Without root the app's sandbox needs a kernel feature that some systems (such as Ubuntu 24.04) reserve.
if [ "$(id -u)" != 0 ] && ! unshare -Ur true 2>/dev/null; then echo "This system only allows Latexic to run safely when it is installed by root. Run: sudo sh $0" >&2; exit 1; fi

echo "Installing Latexic @VERSION@ in $dir"
rm -rf "$dir.new"
mkdir -p "$dir.new" "$bin" "$(dirname "$desktop")" "$(dirname "$icon")"
trap 'rm -rf "$dir.new"' EXIT
tail -n +@LINES@ "$0" | tar xzf - -C "$dir.new" --no-same-owner
touch "$dir.new/.latexic-install"
if [ "$(id -u)" = 0 ]; then chown root:root "$dir.new/chrome-sandbox"; chmod 4755 "$dir.new/chrome-sandbox"; fi
rm -rf "$dir"
mv "$dir.new" "$dir"
if [ -e "$bin/latexic" ] && [ ! -L "$bin/latexic" ]; then echo "$bin/latexic already exists, so the latexic command was not added."; else ln -sfn "$dir/resources/bin/latexic" "$bin/latexic"; fi
cp "$dir/resources/icon.png" "$icon"
cat > "$desktop" <<END
[Desktop Entry]
Type=Application
Name=Latexic
Comment=Write LaTeX and see the PDF
Exec="$dir/latexic-app"
Icon=latexic
Categories=Office;Science;Education;
StartupWMClass=Latexic
END
missing=$(ldd "$dir/latexic-app" 2>/dev/null | sed -n 's/^[[:space:]]*\(.*\) => not found/\1/p')
[ -z "$missing" ] || printf 'Some system libraries are missing, so the window will not open until they are installed:\n%s\n' "$missing"
echo "Done. Open Latexic from your applications, or run: $dir/latexic-app"
case :$PATH: in *":$bin:"*) echo "Command line: latexic --help" ;; *) echo "Command line: $bin/latexic --help" ;; esac
exit 0
