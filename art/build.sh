#!/bin/sh
# Turns the Sculta sources in this folder into the models the game loads.
# The version is pinned so a later release can't change a finished model.
cd "$(dirname "$0")" && exec npx --yes --package=sculta-3d@0.5.1 sculta eval --no-strict --scene --out ../models/guard/guard.glb guard.sculta
