# Live TV measurements on LG webOS

Measurements used Inspector on 0.4.0 with temporary in-memory probes. No server settings changed. The timings below end at the first HTML media playing event, which can precede stable playback. The first channel used H.264 remuxing and the second used H.264 transcoding in Jellyfin logs. No media URLs or credentials are recorded.

| Trial | Previous stream stop and release | PlaybackInfo | From response to playing | Total |
| --- | ---: | ---: | ---: | ---: |
| First channel, initial playback | — | 3.82 s | 3.31 s | 7.15 s |
| Second channel, default | 5.13 s | 5.59 s | 4.41 s | 15.14 s |
| First channel, two-second segments and copy allowed | 2.17 s | 4.01 s | 3.23 s | 9.41 s |
| Second channel, one-second segments | 4.57 s | 3.84 s | 3.53 s | 11.94 s |

These are single observations. Of the 3.20 s difference between the two second-channel trials, about 2.32 s occurred before loading the video. The change cannot be attributed to segment length alone. The response to the explicit close call took about 45 ms. Waiting for the stopped report took much longer. Keep the existing release order to avoid tuner contention.

## Next physical pass

Use the same channel pair, order and dwell time for a minimum of five changes in each direction per build. Compare the median and slowest startup, stalls over 60 seconds, tuner release and final audio and video. The 0.4.1 candidate requests two-second HLS segments with a one-segment minimum, preserving the original stream-copy flags and fallback. This exact configuration still needs testing. Compare Jellyfin tuner acquisition, probing, and transcoder shutdown durations before changing any server configuration.

Check the physical remote and Magic Remote, then sleep during startup, a playing stream and the next-episode countdown. Wake should never launch an unintended episode. Confirm playback with real HEVC, Dolby Vision and HDR10 titles using the TV picture mode and server dashboard. The TV returned probably for both HEVC and Dolby Vision codec probes, which does not confirm HDR output. Check audio, external subtitles, cross-season playback and sustained memory use separately.
