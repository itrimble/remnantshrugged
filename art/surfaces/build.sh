#!/bin/sh
# build.sh <folder of Poly Haven 1k jpgs>: rebuilds models/surfaces.
# Scans are CC0 from polyhaven.com, named <surface>_{color,normal,rough}.jpg.
# Colour and roughness are evened out to a mid-grey average, because the game
# lays them over its own drawn surfaces as detail.
set -e
raw=$(cd "$1" && pwd); out=$(cd "$(dirname "$0")/../.." && pwd)/models/surfaces; mkdir -p "$out"
even() { # in out size quality
  m=$(magick "$1" -resize 1x1! -format '%[fx:0.5/max(u.r,0.02)] %[fx:0.5/max(u.g,0.02)] %[fx:0.5/max(u.b,0.02)]' info:)
  set -- "$1" "$2" "$3" "$4" $m
  magick "$1" -resize "$3x$3" -channel R -evaluate multiply "$5" -channel G -evaluate multiply "$6" -channel B -evaluate multiply "$7" +channel -quality "$4" "$2"
}
while read -r name scan; do
  [ -n "$name" ] || continue
  even "$raw/${scan}_color.jpg" "$out/${name}_color.webp" 1024 82
  even "$raw/${scan}_rough.jpg" "$out/${name}_rough.webp" 512 80
  magick "$raw/${scan}_normal.jpg" -resize 1024x1024 -quality 86 "$out/${name}_normal.webp"
done <<LIST
mud brown_mud_03
concrete dirty_concrete
boards concrete_layers_02
worn concrete_floor_worn_001
rust rusty_metal_02
plate metal_plate_02
wood weathered_planks
asphalt asphalt_02
cloth hessian_230
LIST
