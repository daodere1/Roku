# SpeshTV for Roku

## 0.5.24 source updates

These changes share the 0.5.24 version number. The [in-app notes](source/static/whatsNew/0.5.24.md) still cover 0.5.19 through 0.5.24.

- Choose an interface language in Settings or follow the Roku language. The app saves the choice on the device. Simplified Chinese includes a bundled font for the interface.
- Added [store description drafts](store/roku-descriptions.md) and automated checks for the eight language catalogs and packaged resources.
- Aligned Search and Requests, corrected Requests initialization, and kept focus in the sidebar while Home refreshes or Spotlight updates.
- Shortened menu and artwork transitions. Cards that share a backdrop keep it in place.
- When a video fails before playback begins, the player can retry the same title with remuxing or transcoding. The retry limit prevents repeated startup failures from cycling through the episode queue.

## 0.5.19–0.5.24

- Added gold focus highlights and translucent controls. The sidebar tracks the selected item while scrolling.
- Reduced repeated layout, artwork and detail requests on Home and library grids. Season pages load episode cards in a batch.
- Fixed numeric media IDs in Seerr requests and kept server defaults unless the viewer selects advanced options.
- Reduced package size, updated network calls and allowed cached ratings to be released under memory pressure.

## 0.5.10–0.5.18

- Fixed a startup crash in What's New and corrected launch timing during server setup, sign-in and profile selection.
- Added Roku account email consent with manual username entry. Password sign-in opens first, with Quick Connect available on supported Jellyfin servers.
- Fixed completed episodes reverting to partial progress.

See the [version-by-version notes](source/static/whatsNew/) for earlier changes.
