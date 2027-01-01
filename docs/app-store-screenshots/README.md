# App Store Screenshots

These screenshots come from the real app on a simulator or emulator, not mockups.
The current set was taken from version 4.0.0 (tag `app-v4.0.0`).

| Prefix | Device | Size |
|---|---|---|
| `iphone-6.9-` | iPhone 18 Pro Max simulator | `1320x2868` |
| `ipad-13-` | iPad 13-inch simulator | `2064x2752` |
| `android-phone-` | Android emulator, screen set to 1080x2160 | `1080x2160` |

Google Play rejects screenshots taller than twice their width, so the iPhone
pictures can't be reused there.

Scenes, in listing order: mark Scripture, Discover, reading plan, Observe, Analyze
(key word themes), Look Up, and Read. All use the ASV, which is in the public
domain, and a sample study of John 1. Don't show a licensed translation.
Symbol visibility is set to 45% so the words stay easy to read.

Save them without a transparency channel, because the stores can refuse one:

```bash
magick in.png -alpha off -define png:color-type=2 out.png
```

## Capture workflow

1. Boot/open Simulator.
2. Run or install BibleMarker on the target simulator.
3. Restore a representative backup dataset if needed.
4. Navigate the app to the desired state.
5. Capture with `simctl io screenshot`.

Useful commands:

```bash
xcrun simctl list devices available
xcrun simctl boot <DEVICE_UDID>
open -a Simulator

# Capture a screenshot
xcrun simctl io <DEVICE_UDID> screenshot docs/app-store-screenshots/<filename>.png
```

## Moving a backup between simulators

```bash
IPHONE=<IPHONE_UDID>
IPAD=<IPAD_UDID>
APP=app.biblemarker

IPHONE_DATA=$(xcrun simctl get_app_container "$IPHONE" "$APP" data)
IPAD_DATA=$(xcrun simctl get_app_container "$IPAD" "$APP" data)

LATEST=$(find "$IPHONE_DATA" -name '*.json' -type f -maxdepth 6 -print0 | xargs -0 ls -t | head -1)
cp "$LATEST" "$IPAD_DATA/Documents/"
```

Then restore the JSON backup from the iPad simulator using BibleMarker’s import/restore UI.
