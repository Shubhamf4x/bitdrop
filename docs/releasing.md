# Releasing a new version

The Android and Windows apps look for updates in the latest GitHub release of the repository named in `packages/core/src/updates.ts`.

1. Raise the version: `npm run version:bump -- 1.0.1`
2. Build the packages, the Windows installer and the Android APK.
3. Collect the files: `node scripts/make-release.mjs`
4. Create a GitHub release tagged `v1.0.1`, upload every file from `out/release-v1.0.1`, and publish it as the latest release.

## Google Play

Google Play does not allow apps to update themselves, so its version is built without the updater:

```sh
cd apps/mobile/android
./gradlew bundleRelease -PbitdropStore=play -PreactNativeArchitectures=arm64-v8a
```

The file to upload is `app/build/outputs/bundle/release/app-release.aab`. The `bitdropStore` switch in the generated `app/build.gradle` adds `apps/mobile/store/play/AndroidManifest.xml` to the release build; add those lines again if the folder is regenerated:

```groovy
if (findProperty('bitdropStore') == 'play') {
    sourceSets.release.manifest.srcFile '../../store/play/AndroidManifest.xml'
}
```

## App icons and Plus

The launcher entry lives in `apps/mobile/modules/play-plus` as one `activity-alias` per icon colour. If the `android` folder is regenerated, remove the `MAIN`/`LAUNCHER` intent filter from `.MainActivity` in `app/src/main/AndroidManifest.xml`, or the app shows up twice.

Plus is a one-time product in Google Play with the product ID `plus`. Until that product is active, the app hides Plus and leaves every group unlocked.

## Signing

Every Android release must be signed with the same key, otherwise phones refuse to install the update. The key is kept outside the project; set `BITDROP_SIGNING` to its properties file. Never commit or upload it. The generated `apps/mobile/android/app/build.gradle` reads it in `signingConfigs.release`; add that block again if the folder is regenerated.
