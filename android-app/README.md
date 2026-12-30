# Puzzle for Android

The Chills web app in `index.html`, wrapped with Capacitor so it installs and
runs from the phone, with no network.

The app ID is `com.ziad.chills` and the signing key never changes, so every new
build installs straight over the old one and keeps its data.

## What is in here

```
android-app/
  capacitor.config.json     app id, name, black background
  scripts/prepare-web.mjs   builds www/ from ../index.html
  scripts/make-icons.sh     launcher icons from ../icons/icon-red-1024.png
  web/puzzle-native.js      the phone glue: saving an export, the back button
  android/                  the Capacitor Android project
```

`www/` and the launcher icons are generated. Nothing binary is committed.

## Build it on GitHub, from the phone

Actions -> **Build Puzzle APK** -> Run workflow. Two boxes: the version code
(must go up for an update to install) and the version name. When it finishes,
open **Releases** in the repo and tap `Puzzle.apk`. That is the file to install.

The workflow refuses to build if `index.html` is not the live site (sha256
starting `13b6de37`), so it can never quietly wrap a different app.

### Secrets it needs

Repository -> Settings -> Secrets and variables -> Actions -> New repository
secret. Four secrets:

| Name | What goes in it |
| --- | --- |
| `PUZZLE_KEYSTORE_BASE64` | the keystore file, base64 encoded, one line |
| `PUZZLE_KEYSTORE_PASSWORD` | the keystore password |
| `PUZZLE_KEY_ALIAS` | `chills` |
| `PUZZLE_KEY_PASSWORD` | the same as the keystore password |

The key itself is never in this repo. Losing it means no future build can
install over an installed copy, so keep a copy of the `.jks` somewhere private
that is not this repo.

## Build it here

```bash
cd android-app
npm ci
node scripts/prepare-web.mjs
bash scripts/make-icons.sh
npx cap sync android

cd android
export PUZZLE_KEYSTORE=/path/to/chills.jks
export PUZZLE_KEYSTORE_PASSWORD=...
export PUZZLE_KEY_ALIAS=chills
gradle assembleRelease        # or ./gradlew assembleRelease
```

The APK lands in `android/app/build/outputs/apk/release/app-release.apk`.
Without the three `PUZZLE_*` variables it still builds, unsigned.

## What Android needed, and nothing else

`index.html` is the source of truth and is copied byte for byte, except:

1. the Google Fonts `<link>` points at `fonts/fonts.css`, filled at build time
   with the same faces, so the app has no network dependency at all
2. one `<script src="puzzle-native.js">` before `</body>`, for saving an export
   through Android's own file picker and for the back button
3. the name reads Puzzle instead of Chills (title, wordmark, web app title)
4. `sw.js` is not copied: a service worker inside the APK can serve a stale
   copy of the app after an update

Everything else — markup, CSS, JS, `SEED`, the `chls-` storage namespace, the
data format — is untouched. Data written by earlier builds stays readable.
