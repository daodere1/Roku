# LG hardware observations · 0.4.0

Development install on a physical LG TV with Chromium 68.0.3440.106. Inspector injected keydown events and DOM clicks. Tests used the saved account and live server. Neither factory reset nor sign-out was performed.

Tested IPK SHA-256 **FB877BED3C9FF76893754670C2986DB58306B4D0702A509925EAAC0D34BDB2C1**. The original 0.4.0 build opened blank because Chromium 68 blocked file URLs under the self directive. The replacement keeps the same developer version, permits local package files explicitly, and checks these directives in the build.

| Area | Observed result |
| --- | --- |
| Upgrade and startup | Corrected IPK installed and launched. Inspector reported 0.4.0 and 1920 × 1080. Three viewer tiles including Add Profile appeared. |
| Profile and Home | Choosing the saved owner opened Spotlight and 98 cards. A preview appeared. |
| Settings | OK opened Privacy. Back returned focus to the Privacy control. |
| Live TV | Guide populated 12 channels. The first stream decoded at 1280 × 720. Up and Right exposed five cards with five airtimes. Playback advanced from 23.244 to 24.849 seconds. Back dismissed the strip while playback continued. |
| Tuning | CH+ changed the channel and decoded at 1920 pixels wide. CH− returned to the original channel with 1280 pixels wide and playback at 26.196 seconds. Both reached readyState 4. |
| Exit playback | Back paused the player, showed the guide and restored channel focus. Home repopulated. No captured script errors or policy violations during the observed navigation. |

**Follow-up** — Initial tuning had no decoded frame at 6.3 seconds and CH+ still had none at 8 seconds. Measure server startup separately before claiming fast tuning. Confirm picture, sound, physical remote keys, wheel, pointer, sleep and wake, cold boot, restricted profiles, on-demand playback, HDR, subtitles and longer sessions manually. See [remaining matrix](AUDIT.md). These observations do not constitute LG approval.
