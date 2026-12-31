#!/bin/sh
# build.sh <folder of downloaded Rocketbox files>: rebuilds models/people.
# Files come from github.com/microsoft/Microsoft-Rocketbox (MIT), Assets/.
# A file that already exists is kept; delete it to rebuild it.
set -e
raw=$(cd "$1" && pwd); cd "$(dirname "$0")"; out=$(cd ../.. && pwd)/models/people
blender=${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}
run() { "$blender" -b --factory-startup -P convert.py -- "$@" 2>&1 | grep -E 'Error|Traceback' || true; [ -s "$3" ]; }
fresh=
make() {
  # Existing crowd5 used to share Varga's head. Rebuild that one role once.
  if [ -s "$out/$2/body.glb" ] && { [ "$2" != crowd5 ] || [ -s "$out/$2/m008_head_color.webp" ]; }; then return 0; fi
  case "$2" in guard1) fresh=yes ;; esac
  mkdir -p "$out/$2"
  ./textures.sh "$raw/$3" "$out/$2" "$4"
  if [ "$2" = corporal ]; then ./markings.sh "$out" corporal; fi
  run "$1" "$raw/$3/$3.fbx" "$out/$2/body.glb"
}
person() { make person "$1" "$2" 1024; }
crowd() { make crowd "$1" "$2" 512; }      # fewer triangles, smaller pictures
clip() { [ -s "$out/clips/$1.glb" ] || run clip "$raw/anim/$2.max.fbx" "$out/clips/$1.glb"; }
mkdir -p "$out/clips"
while read -r kind name source; do [ -z "$kind" ] || "$kind" "$name" "$source" </dev/null; done <<LIST
person mara Female_Adult_07
person nadia Female_Adult_04
person kestrel Security_Male_01
person vance Male_Adult_03
person oake Male_Adult_18
person pilgrim1 Gardener_Male_01
person pilgrim2 Female_Adult_14
person pilgrim3 Male_Adult_20
person watch1 Delivery_Male_01
person watch2 Male_Adult_05
person guard1 Police_Female_01
person guard2 Police_Male_02
person corporal Military_Female_02
person suit1 Business_Male_01
person suit2 Business_Male_03
person crew1 Construction_Male_03
person crew2 Construction_Male_04
person crew3 Construction_Male_07
person crew4 Construction_Female_01
person wood Wood_Male_01
crowd crowd0 Female_Adult_01
crowd crowd1 Male_Adult_02
crowd crowd2 Male_Adult_04
crowd crowd3 Female_Adult_05
crowd crowd4 Male_Adult_06
crowd crowd5 Business_Male_02
crowd crowd6 Female_Adult_08
crowd crowd7 Male_Adult_09
crowd crowd8 Male_Adult_11
crowd crowd9 Female_Adult_09
crowd crowd10 Male_Adult_12
crowd crowd11 Male_Adult_13
crowd crowd12 Female_Adult_13
crowd crowd13 Male_Adult_14
crowd crowd14 Male_Adult_20
crowd crowd15 Female_Adult_15
clip f_idle f_idle_neutral_01
clip f_talk f_gestic_talk_neutral_01
clip f_walk f_walk_neutral_01
clip f_run f_run_neutral
clip f_kneel f_crouch_idle
clip f_look f_idle_look_around_01
clip f_listen f_gestic_listen_neutral_01
clip m_idle m_idle_neutral_01
clip m_talk m_gestic_talk_neutral_01
clip m_walk m_walk_neutral_01
clip m_run m_run_neutral
clip m_kneel m_crouch_idle
clip m_look m_idle_look_around_01
clip m_listen m_gestic_listen_neutral_01
clip m_work m_work_mid
LIST
[ -z "$fresh" ] || ./markings.sh "$out"      # printed once, on newly made uniforms
