#!/bin/sh
# markings.sh <models/people>: the guards belong to the Sluice, not to a real
# police force. Covers the lettering on their uniforms and prints SLUICE.
set -e
cd "$1"
font=${FONT:-/System/Library/Fonts/Supplemental/Arial Bold.ttf}
# file, left, top, width, height, turn in degrees, colour, words
patch() {
  magick -size 400x120 xc:'#17181a' -font "$font" -pointsize 92 -fill "$7" -gravity center -annotate 0 "$8" \
    -rotate "$6" -resize "$4x$5!" -attenuate 0.15 +noise Gaussian miff:- | magick "$1" miff:- -geometry "+$2+$3" -composite -quality 86 "$1"
}
# Osei's wet-weather kit. Cover the source uniform's name tapes, flag and
# airborne insignia. Resize the transfers *before* following the sleeve seams.
if [ "${2:-}" = corporal ]; then
  kit() {
    file="corporal/sf004_${1}_color.webp"
    shift
    magick "$file" -modulate 100,30,100 -fill '#192538' -colorize 46% \
      -font "$font" -pointsize 106 -fill '#f0cc83' -background none "$@" -quality 90 "$file"
  }
  kit body \
    \( -size 500x150 xc:'#18202b' -gravity center -annotate 0 OSEI -resize 58x19! -rotate 180 +repage \) -gravity northwest -geometry +482+365 -composite \
    \( -size 500x150 xc:'#18202b' -gravity center -annotate 0 SLUICE -resize 55x29! -rotate 15 +repage \) -gravity northwest -geometry +147+542 -composite \
    \( -size 500x150 xc:'#18202b' -gravity center -annotate 0 OSEI -resize 53x18! -rotate 8 +repage \) -gravity northwest -geometry +139+609 -composite \
    \( -size 500x500 xc:'#18202b' -gravity center -annotate 0 SG -resize 52x56! -rotate -12 +repage \) -gravity northwest -geometry +822+578 -composite
  kit helmet \
    \( -size 500x150 xc:'#18202b' -gravity center -annotate 0 OSEI -resize 65x20! -rotate -23 +repage \) -gravity northwest -geometry +618+560 -composite
  kit equipment
  exit 0
fi
g1=$(ls guard1/*_body_color.webp); g2=$(ls guard2/*_body_color.webp)
patch "$g1" 443 438 92 38 0 '#b9c0c4' SLUICE
patch "$g1" 118 531 72 36 0 '#b9c0c4' SLUICE
patch "$g1" 842 529 72 36 0 '#b9c0c4' SLUICE
patch "$g1" 520 848 72 148 90 '#b9c0c4' SLUICE
patch "$g2" 440 262 136 60 180 '#b58a2a' SLUICE
patch "$g2" 403 436 90 42 0 '#b58a2a' SLUICE
