#!/bin/sh
# textures.sh <folder of Rocketbox .tga files> <output folder> [size]
# Colour and surface direction at the given size (1024), gloss turned into roughness at half.
set -e
s=${3:-1024}; h=$((s / 2))
for f in "$1"/*_color.tga "$1"/*_color_acu.tga; do
  [ -f "$f" ] || continue
  n=$(basename "$f" .tga)
  n=${n%_acu}
  n=${n%_color}
  case "$n" in
    *opacity*) magick "$f" -resize "${s}x$s" -define webp:alpha-quality=90 -quality 84 "$2/${n}_color.webp" ;;
    *) magick "$f" -alpha off -resize "${s}x$s" -quality 86 "$2/${n}_color.webp" ;;
  esac
  if [ -f "$1/${n}_normal.tga" ]; then magick "$1/${n}_normal.tga" -alpha off -resize "${s}x$s" -quality 90 "$2/${n}_normal.webp"; fi
  if [ -f "$1/${n}_specular.tga" ]; then magick "$1/${n}_specular.tga" -alpha off -colorspace Gray -resize "${h}x$h" -negate +level 30%,100% -quality 84 "$2/${n}_rough.webp"; fi
done
