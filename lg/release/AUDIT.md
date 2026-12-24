# SpeshTV for LG webOS · 0.4.0

**Disposition — hardware QA candidate.** Do not mark unresolved items as passed. The last viewer-confirmed Live TV build was 0.3.21. See [0.4.0 LG hardware observations](HARDWARE-040.md) for the first device run. Only claim support for models and services exercised on the final package.

## Reproduce the engineering checks

Run **npm ci** and **npm run release:check** in lg. Use Node, Chrome, ffmpeg with libx264 and bsdtar. The second browser run uses the extracted minified IPK. The tests use simulated servers and a real encoded H.264 clip. They cannot certify LG decoders, power transitions or service availability.

- Package identity is cc.oriemplx.speshtv. Check this and vendor SpeshTV against the seller account. Build output is out/cc.oriemplx.speshtv_0.4.0_all.ipk.
- Manifest declares 1920×1080, web type, 80 and 130 pixel PNGs and an empty requiredACG. No direct Luna service requests were found. Review changes to service libraries manually. The build checks for common direct calls.
- Use icon-400.png for Seller Lounge. The vector source and generator are included. Only files in app ship to TVs.
- Source tests cover remote and pointer focus, Back, wheel behavior, stored session retry, profile permissions, guide navigation, tuner handoff, progress and parental restrictions. The integration run includes sign-in, playback, completion, settings, privacy, sign-out and restoration.
- Language catalog checks cover placeholders and missing labels. Verify text on TV with a fluent reviewer. UI translation does not translate server content.

## Hardware test record still required

Record model, firmware, build, locale, remote type, date and actual result per case. Use the official [LG checklist](https://webostv.developer.lge.com/distribute/app-self-checklist) and the [current QA files](https://webostv.developer.lge.com/assets/checklist/documents_for_app_qa.zip). The following groups correspond to the functional test numbers in version 5.0.

| Cases | Exercise | Evidence still needed |
| --- | --- | --- |
| 1–3 | Clean install, upgrade, cold start, exit and restart | First usable screen, correct icon, preserved preferences and appropriate account |
| 4–9 | Check optional trailer embeds, aspect, text, focus and flicker | Screenshots at 1080p and on the smallest targeted display. Check provider behavior and ad applicability |
| 10–17 | Exercise every action, keyboard, loading, cancellation and failure recovery | Disconnect networking during sign-in and playback. Retry after reconnecting. Repeat sleep and wake. Confirm no hanging or hidden playback |
| 18–25 | Account access, search, sign-out, PIN, terms and optional features | Test invalid, disabled and restricted accounts. Verify a saved owner cannot be selected from a locked profile. Explain inapplicable registration or payment cases |
| 26–40 | D-pad, Magic Remote pointer, wheel, OK, Back, CH rocker, Home and Exit | Test both remotes. Check Back from a preview and from actual entry, including webOS 23–25. Verify no background audio or duplicate key handling |
| 41–42 | Change languages, relaunch, check sound | Confirm fonts, truncation, mute, trailer setting and audio track selection |
| 43–52 | Live TV and on demand, aspect, subtitles, seek, resume, completion, unsupported media | Confirm 4K HEVC, HDR10, Dolby Vision where supported, audio fallback and HLS against the Jellyfin dashboard. Check end of season transition, repeated surfing and extended viewing for leaks |
| 53 | Reset behavior | Use a dedicated resettable test device. Do not reset a viewer’s TV |
| Other Check Points | Content and regional review | Review the full second worksheet against demo media, artwork, trailers, ratings and target territories |

## Submission dependencies

Complete the official result sheet with actual observations and reasoned applicability. Transfer the [walkthrough](REVIEW.md) into LG’s UX scenario template with screenshots from a rights-cleared test library. Provide a dedicated online reviewer account in Seller Lounge only. Confirm server reachability from review regions, contact mailbox, privacy URL, localized listing, age rating, distribution rights, target devices and seller identity. The [privacy draft](PRIVACY.md) requires operator review and hosting. No LG submission or certification is implied.

[LG approval process](https://webostv.developer.lge.com/distribute/app-approval-process) · [Icon specifications](https://webostv.developer.lge.com/develop/getting-started/app-resources) · [ACG guidance](https://webostv.developer.lge.com/develop/guides/acg-guide)
