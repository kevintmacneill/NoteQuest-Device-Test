# Standalone piano device diagnostic v0.2

Public, generic adult engineering test only. No private game source, content, accounts, scoring, recording or audio upload. The live page requires HTTPS and explicit permission. Stop capture before leaving. 

Author qualification: 95 checks in a JavaScript isolate using synthetic waveforms and mocked browser audio/DOM/permission APIs. v0.1 fails the new overlapping-window control (skip overlapping windows). v0.2 spaces reads by the nominal analyser window duration using the audio context clock, disarms after a stable wrong note or sampling gap, requires quiet before matching, handles suspended/ended/denied/late capture, and retains the same generic exercise. Clock spacing is not verified sample identity or hardware timing. Tests do not qualify piano pitch accuracy, polyphony, tuning, ambient noise, latency, real browser behavior or formal assessment. Thresholds and three-window confirmation are experimental. Standalone Node replay command: `node qualify.cjs` (not run in Node by author). 

Actual adult acceptance: grant mic access on HTTPS, check quiet, C4/D4/E4 pitch, wrong note followed by another without quiet, release and correct progression, stop/hide, permission denial/restart. No actual learner or production use.
