# SpeshTV for LG webOS TV

0.1.0 is an English-language developer build. The webOS app lives entirely in lg/app. Roku files at the repository root are the historical branch base, not inputs to this build.

## Build and test

From lg with Node.js and npm installed, run

    npm ci
    npm test
    npm run build

Tests require Chrome and ffmpeg with libx264 on PATH. They intercept Jellyfin requests locally and play a generated H.264 clip. The build uses the LG CLI to produce out/cc.oriemplx.speshtv_0.1.0_all.ipk. Only the app directory is packaged.

## TV verification

Enable Developer Mode and Key Server on your LG TV. From lg run the following, using tv as the device name and entering the IP shown on your television.

    npx ares-setup-device
    npx ares-novacom --device tv --getkey
    npx ares-install --device tv out/cc.oriemplx.speshtv_0.1.0_all.ipk
    npx ares-launch --device tv cc.oriemplx.speshtv

Enter a trusted Jellyfin URL (prefer HTTPS), username and password. The device retains the server URL, user ID and access token in local storage until sign-out. HTTP exposes traffic on the network. Never commit credentials.

Use arrows and OK or the Magic Remote pointer. Back returns to the previous view. During playback use OK to pause or resume and Left or Right to seek ten seconds.

## Before store submission

- Confirm the app ID and vendor with the LG Seller Lounge account owner. Check icons, privacy disclosures, supported TV generations and store artwork.
- On hardware verify keyboard, pointer, Back and exit, sleep and resume, sign-in persistence, server connectivity, TLS and cross-origin behavior.
- Test movies, series, favorites, search, Live TV, resume after stopping, watched state after credits and server HLS transcoding with unsupported files. Check the actual Jellyfin dashboard for final positions.
- Remaining Roku features include Quick Connect, multiple profiles, Requests, localization, guide, track selection, subtitles and autoplay. No store submission or hardware certification is implied.
