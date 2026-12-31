# Voices

**Built with Fish Audio.** Recorded on 28 December 2026 with [Drama 3](https://huggingface.co/fishaudio/drama-3)
([Strix Halo files](https://huggingface.co/Harsha001/Drama-3-ROCmFPX-GGUF)) under the Fish Audio Community License 1.0:
commercial use is free only while yearly revenue, affiliates included, is under US$500,000. Every voice was invented
by the model from a written description; no real person was copied.

`lines.json` finds a recording by a hash of the speaker and the exact words, so a reworded line falls silent until it is
recorded again; `tests/voice.mjs` lists any that are. The scripts and character voices are in `art/voices`.

Varga's answers are in `varga/` and the shouts people make in the world are in `barks/` (`barks` in `lines.json`).
Both were cast and recorded the same way with `ines.mjs`, `barks.py` and `pack_ines.py`. His voice is an original one:
a low, gravelly man, almost a whisper (`inesm.voice.gguf`). It replaced a woman's reading on 28 December 2026.

The endings are read by a narrator (`wren.voice.gguf`, `narrator/`), and Mara or the Calder desk speaks when an implant
wakes. The guards' alerts and everyone's cries of pain are in `barks/` too. Cries have no words to check, so those takes
were picked by length and pitch, not by ear. In the [campaign preview](../scripts/atlas/README.md), the listening room
can play the original exchange. The four readings in `missing/` are reconstructions. Each becomes available only after
the player prints its withheld line. A training strip never plays a patient’s voice. Wren’s desk and the journal also
offer the first paragraph of the original narrated ending, matched to the player’s water and gate history.
`pack_narrator.py` and `pack_new.py` packed them.

The campaign uses two excerpts from `tape/nadia-tape-55272d.mp3`. The ferry excerpt starts at 24.085 seconds and the
cab fragment at 31.138 seconds. Both run to the end of the same recording. The player can compare them on the quay
if Varga has the recorder, or in the archive later. The build checks the recording against its original checksum in
`scripts/atlas/recordings.mjs`. If Renn is recorded again, listen for the two silent gaps and update the frame positions there.

On 29 December 2026 the script was put into plainer English and 112 reworded lines, plus the four implant messages, were
recorded again with the same voices, three takes each. `pack_edit.py` kept the take whose words matched best when a speech
recogniser read it back, then the one nearest the speaker's usual pitch. They were not picked by ear. Recordings of the old
wording are still here and still listed; no line in the game asks for them.

On 30 December 2026 two implant messages got a second wording: Mend when nobody is hurt, and Steady when no headcount was
given. `barks/mara_mend_well`, `desk_mend_well`, `mara_steady_plain` and `desk_steady_plain` were recorded that evening,
three takes each, and picked the same way by `pack_wake.py`. They were not picked by ear.
