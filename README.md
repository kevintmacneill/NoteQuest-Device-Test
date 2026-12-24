# Standalone piano device diagnostic v0.6

Public generic adult engineering test, not a game. No private code/assets/curriculum, accounts, recording, uploads, scoring or mastery. HTTPS and explicit microphone permission required.

## Distinct note strikes
Separate test sequence C4 C4 D4 D4 C4. Existing calibration, note matching and guarded play-after-me paths retained. Each strike requires three nominal quiet windows followed by three stable matching-pitch windows above the calibrated note floor. A low-amplitude tonal-tail check (DC removal and normalization for signals ≥ .001 RMS and within the quiet threshold) conservatively prevents some fading tones from being mistaken for quiet. A candidate whose pitch changes, an uncertain/weak candidate, a wrong note, clipping or a sampling gap requires fresh quiet. After a match, the sequence cannot advance again until quiet is confirmed. Completion requires quiet after the final strike. Mode switch, recalibration, stop and hide discard this test state. No automatic next-model playback in this mode.

A tentative observed sounding span is reported only after three quiet windows and continuous same-pitch observations; weaker uncertain tails, clipping or gaps invalidate the span. The displayed span is the interval between first and last pitch observations, not physical key-down duration, onset timestamp, release time, pedal state or proof of acoustic silence. This is separated-note practice only: fast repetitions over a ringing note are held, not supported. Fixed gates and clock spacing remain experimental; actual sample independence, false positives, latency and real acoustic performance not qualified. No source discrimination or polyphonic claim.

## Evidence
Exact v0.6 script passed 158 simulated assertions: 132 predecessor checks replayed unchanged plus 26 new repeated-note/lifecycle assertions. Includes initial sounding rejection, held notes, low tonal decay, short quiet, wrong pitch, changing pitch, overlapping windows, gaps, uncertainty, approximate span only after quiet, final closure, restart and mode/calibration/hide cancellation. Original pitch-detector source unchanged; prior 880 stress checks and receipt are historical v0.4 evidence, not rerun here. Author JavaScript isolate, mocked APIs; Node CLI and real device not run. Independent review pending. Replay: node qualify.cjs; node stress.cjs.

## Adult test
Open HTTPS test page, grant mic, remain quiet for calibration. Verify single-note matching and play-after-me first. For repeated-note test play C4 C4 D4 D4 C4 separately; hold the first C, verify no second count until quiet and a new strike; check wrong notes and quiet retry; test stop/hide and restart. Do not use for actual learner assessment.
