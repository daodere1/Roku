# Live TV measurements on LG webOS

Measurements used Inspector on 0.4.0 with temporary in-memory probes. No server settings changed. The timings below end at the first HTML media playing event, which can precede stable playback. The first channel used H.264 remuxing and the second used H.264 transcoding in Jellyfin logs. No media URLs or credentials are recorded.

| Trial | Previous stream stop and release | PlaybackInfo | From response to playing | Total |
| --- | ---: | ---: | ---: | ---: |
| First channel, initial playback | — | 3.82 s | 3.31 s | 7.15 s |
| Second channel, default | 5.13 s | 5.59 s | 4.41 s | 15.14 s |
| First channel, two-second segments and copy allowed | 2.17 s | 4.01 s | 3.23 s | 9.41 s |
| Second channel, one-second segments | 4.57 s | 3.84 s | 3.53 s | 11.94 s |

These are single observations. Of the 3.20 s difference between the two second-channel trials, about 2.32 s occurred before loading the video. The change cannot be attributed to segment length alone. The response to the explicit close call took about 45 ms. Waiting for the stopped report took much longer. Keep the existing release order to avoid tuner contention.

## Trial design before installation

Use the same channel pair, order and dwell time for a minimum of five changes in each direction per build. Compare the median and slowest startup, stalls over 60 seconds, tuner release and final audio and video. The 0.4.1 candidate requests two-second HLS segments with a one-segment minimum, preserving the original stream-copy flags and fallback. The following run tested that configuration. Compare Jellyfin tuner acquisition, probing, and transcoder shutdown durations before changing any server configuration.

Check the physical remote and Magic Remote, then sleep during startup, a playing stream and the next-episode countdown. Wake should never launch an unintended episode. Confirm playback with real HEVC, Dolby Vision and HDR10 titles using the TV picture mode and server dashboard. The TV returned probably for both HEVC and Dolby Vision codec probes, which does not confirm HDR output. Check audio, external subtitles, cross-season playback and sustained memory use separately.

## 0.4.1 hardware results

LG OLED65CXPUA, SDK 5.6.2, firmware 04.64.00, Chromium 68. Package SHA-256 **636810B4F65BD4BF0AC0F96333F22545C91210A8CBF04536F37BAE486BACD006**.

Inspector sent alternating channel keys with about 2.5 seconds of playback between changes. The channel status appeared and cleared in every trial. All ten switches started playback. Excluding initial playback, median 11.166 seconds, range 9.175–15.992 seconds. CH+ median 11.521 seconds, CH− median 10.810 seconds. The original build only has single observations. No controlled speedup is established.

All timings below are milliseconds from command to first playing event, split at the start and response headers of PlaybackInfo. The first column of durations includes UI work and waiting for release. The second column of durations includes server and network time.

| Switch | Width | Before request | PlaybackInfo | Response to playing | Total |
| --- | ---: | ---: | ---: | ---: | ---: |
| Initial | 1280 | 65 | 4079 | 3306 | 7450 |
| 1 | 1920 | 2240 | 3897 | 3756 | 9893 |
| 2 | 1280 | 5038 | 3835 | 3199 | 12072 |
| 3 | 1920 | 2528 | 3884 | 3579 | 9991 |
| 4 | 1280 | 2230 | 5349 | 3231 | 10810 |
| 5 | 1920 | 5040 | 5001 | 3704 | 13745 |
| 6 | 1280 | 2327 | 4910 | 3132 | 10369 |
| 7 | 1920 | 6362 | 5790 | 3840 | 15992 |
| 8 | 1280 | 2192 | 3709 | 3274 | 9175 |
| 9 | 1920 | 3885 | 4042 | 3594 | 11521 |
| 10 | 1280 | 4295 | 4591 | 3132 | 12018 |

Jellyfin logs confirmed two-second segments, alternating H.264 remux and NVENC transcode. The server took roughly 0.5–3.3 seconds just to stop FFmpeg in sampled logs. Median time to the new PlaybackInfo response was 7.75 seconds. Prioritize tuner open, probe and shutdown timing. Do not disable serialized cleanup based on this run. No server configuration changes were made.

### Other device checks

- A temporary TV-only HTTP server supplied generated muted fixtures. Blob MP4 playback failed with media error 4. HTTP range delivery worked. No media account history was needed for these clips.
- H.264 video paused at 0.421 s, jumped to 30.421 s and rewound to 20.421 s. One external WebVTT cue was active. Pause synopsis displayed and resume advanced the clock.
- A 4-second 3840 × 2160 HEVC Main 10, BT.2020 PQ test clip played. This demonstrates decode support only. Real HDR output, sustained bitrate, Jellyfin direct play, audio and Dolby Vision require separate tests.
- Two sets of 20 Settings → Privacy → Back cycles restored focus 40/40 times. Each ended with zero history entries and 69 visible-document elements. After Inspector garbage collection both runs measured 917 DOM nodes and 218 listeners, with approximately 6.33 MB used JS heap. This is a short navigation check, not a memory soak.
- Automated lifecycle tests covered hidden playback and pending autoplay. Physical sleep/wake and remote input, connection recovery, sustained playback, real episode transitions and hardware color/audio verification remain open. TV returned to Home.
