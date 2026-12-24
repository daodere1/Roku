# SpeshTV for LG webOS TV

0.4.1 is a multilingual developer build. The webOS app lives entirely in lg/app. Roku files at the repository root are the historical branch base, not inputs to this build.

## Build and test

From lg with Node.js and npm installed, run

    npm ci
    npm test
    npm run build

Package verification uses bsdtar (tar.exe on Windows, or set TAR to bsdtar). Tests require Chrome and ffmpeg with libx264 on PATH. They intercept Jellyfin requests locally and play a generated H.264 clip. The build uses the LG CLI to produce out/cc.oriemplx.speshtv_0.4.1_all.ipk. Only the app directory is packaged.

## TV verification

Enable Developer Mode and Key Server on your LG TV. From lg run the following, using tv as the device name and entering the IP shown on your television.

    npx ares-setup-device
    npx ares-novacom --device tv --getkey
    npx ares-install --device tv out/cc.oriemplx.speshtv_0.4.1_all.ipk
    npx ares-launch --device tv cc.oriemplx.speshtv

Enter a trusted Jellyfin URL (prefer HTTPS), username and password. The device retains the server URL, user ID and access token in local storage until sign-out. HTTP exposes traffic on the network. Never commit credentials.

Use arrows and OK or the Magic Remote pointer. Back returns to the previous view. During playback use OK to pause or resume and Left or Right to seek ten seconds.

## Before store submission

- Confirm the app ID and vendor with the LG Seller Lounge account owner. Check icons, privacy disclosures, supported TV generations and store artwork.
- On hardware verify keyboard, pointer, Back and exit, sleep and resume, sign-in persistence, server connectivity, TLS and cross-origin behavior.
- Test movies, series, favorites, search, Live TV, resume after stopping, watched state after credits and server HLS transcoding with unsupported files. Check the actual Jellyfin dashboard for final positions.
- Server integration tests use simulated Jellyfin, Seerr and Core responses. Server content and provider errors retain their original language. Verify Emby-specific authentication, LG remote events, fonts, PIN entry and rating behavior on hardware. No LG submission has been made.

## Features introduced in 0.2.0

- Password and Quick Connect sign-in, saved accounts, SpeshTV Core profile creation, switching, avatars and launch picker. Secondary profile tokens are held in memory.
- Discover offers genres, studios, nine network links, a 90-day Eastern calendar, music, playlists and photos. Network discovery and remote schedules require configured plugins.
- Requests supports Seerr search, discovery, watchlists, seasons, HD and 4K requests, optional service overrides and pending cancellation.
- Live TV includes guide filters, preview, channel switching, favorites, recording playback and scheduling when supported by the server.
- Details include watched and favorite actions, local trailers, cast, related items, audio and subtitle choices, and subtitle downloads. Reopen details after downloading subtitles.
- Settings includes app language, motion, progress indicators and next-episode autoplay. Eight locale catalogs are included. Regeneration with localize.cjs requires the sibling speshtv-roku-github source checkout. Normal builds use the committed catalogs.

## 0.4.1 Live tuning candidate

The live player requests two-second HLS segments and skips superseded progress writes. A channel label remains visible during startup. Hiding the app cancels pending next-episode actions and pauses late playback. See [device measurements](release/TUNING.md).

## 0.4.0 LG engineering audit

See [release evidence and outstanding checks](release/AUDIT.md). Run npm run release:check from lg to test sources, build and verify the IPK, and repeat the integration run on the packaged files. Run npm run icons only when the SVG mark changes.

## 0.3.21 Live listings and channel handoff

Channel cards show the current program and airtime. Live tuning waits for the previous stream to close.

## 0.3.20 Channel surfing

Use CH+ or CH− to tune immediately within the guide lineup. Hold to repeat on supported remotes. Page Up and Page Down also work.

## 0.3.19 Live TV browsing

Press Up during full-screen guide playback. Browse with Left or Right, tune with OK, or dismiss with Down or Back.

## 0.3.18 Spotlight rotation

Alternate up to four unwatched movies and four unwatched series, preserving the current title during refresh.

## 0.3.17 Spotlight sizing and Back

The preview frame adapts to the video proportions. Back dismisses a playing Home preview before exiting. Playback restores focus to a visible control.

## 0.3.16 Trailers and Home navigation

Trailers fill the player without an on-screen toolbar. OK toggles playback, Left and Right seek, and Back closes the trailer. Spotlight previews fit inside the rounded frame. Home episode and season cards open their series page.

## 0.3.15 Episode completion

SpeshTV checks the watched status after reporting a finished episode and continues into the next available season when autoplay is enabled.

## 0.3.14 Remote seeking

Press Left to rewind 10 seconds and Right to jump ahead 30 seconds during on-demand playback, including while paused. Left and Right still navigate the tools row.

## 0.3.13 Rounded spotlight

Press Left or Right on the focused frame to switch titles, and OK to open details.

## 0.3.12 Spotlight recommendations

Home prioritizes unwatched trending films and series from the signed-in library. Focus outlines the entire preview and the title stays visible in the upper right during playback.

## 0.3.11 Spotlight

Home previews play with sound and advance on completion. Turn off Spotlight trailers with sound in Settings to keep the rotating artwork.

## 0.3.10 In-app trailers

YouTube trailers use the HTTPS player in trailer-host, served at https://apps.oriemplx.cc/trailer/. The video ID travels in the URL fragment. Keep this directory in sync with the hosted files. Direct video links play in an HTML video element. Back closes the trailer, OK toggles playback, and Left rewinds 10 seconds and Right advances 30 seconds.

## 0.3.9 Discover and Live TV

Streaming services show matching library titles first. Live TV opens with Guide, Recordings, Schedule and Series recordings. Use arrow keys to explore listings and Back to return to the current time.

## 0.3.8 Trailers, Requests and navigation

Play Trailer uses Jellyfin local files or remote links. YouTube links use the LG launcher with a browser fallback. Studios opens the library directory. Profiles and Sign out are in Settings. Requests uses horizontal discovery rows and artwork shortcuts.

## 0.3.6 Shows and profiles

Series pages open a season picker. Episode grids use profile resume and Next Up data, with a season history fallback. Profile editing and saved accounts are under Manage profiles.

## 0.3.5 Title and player screens

Movie and episode pages include cast, chapters and technical details. Pause for two seconds to see the synopsis. Press OK to resume or Down for controls. Bookmarks are local to the device and user. Live TV retains its own controls.

## 0.3.2 Home and playback

Home groups recent additions by library. On TVs reporting HEVC Main 10, playback negotiates up to 120 Mbps with MKV and MP4 support. Audio conversion can preserve video through fragmented MP4 HLS. Burned subtitles or decoder failure can require video conversion.

## 0.3.1 Home and profiles

The launch picker defaults on for supported Core accounts. Kids Mode, PIN protection and explicit opt-outs take priority. Home features rotating spotlight art and landscape cards. Recently added falls back to a date-sorted library query when Latest is unavailable.

## 0.3.0 parental controls and navigation

Open Settings → Parental controls to create a 4–8 digit device PIN. Choose a rating to block it and stronger ratings, optionally block unrated titles, then save. These selections belong to the current server and user. An episode's explicit rating takes priority. If the rating is missing, SpeshTV looks up the series and hides the episode if that lookup fails.

Kids Mode applies across this TV and simplifies Home. Set rating restrictions separately. Select Parental controls on the top bar to exit with the PIN. While Kids Mode or rating restrictions are active, SpeshTV hides Live TV, Requests and other catalogs where reliable ratings cannot be guaranteed. Account switching requires authorization. Core profile tokens remain session-only. An active secondary profile with device protections requires a PIN before restoring the owner account.

The PIN protects the local interface. Clearing application data removes these preferences. Use Jellyfin's own account permissions and age limits for enforcement on the server and on other devices. Test with restricted accounts and verify access schedules on the target TV.

Library browsing adds sort, unplayed and shuffle controls. Hold OK on a movie, episode or channel to open actions. Verify the long press on the intended LG remote. Server-provided titles and messages may remain in their original language.

Run npm test and npm run build from lg. The browser tests use generated media and simulated responses. They do not contact a production library. Run node localize.cjs with the sibling Roku checkout to update the bundled translations.
