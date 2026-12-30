# Bitdrop

Send files straight from one device to another, anywhere in the world. No account needed.

## Download

- **Android:** [Bitdrop.apk](https://github.com/Shubhamf4x/bitdrop/releases/latest/download/Bitdrop.apk)
- **Windows:** [Bitdrop-Setup.exe](https://github.com/Shubhamf4x/bitdrop/releases/latest/download/Bitdrop-Setup.exe)

Android needs version 10 or newer and a 64-bit phone. Your phone may ask you to allow installing apps from your browser.
Windows may show an "unknown publisher" message, because the installer is not signed with a paid certificate.

Both devices need to be online with Bitdrop open while files are being sent. Some strict networks can block the connection.

Installed apps look for new versions here: Settings → About → Check for updates.

## For developers

You need Node.js 20 or newer, and Android Studio (Android) or Xcode (iOS and macOS).

```sh
npm install
npm run dev
npm run desktop:build
npm test
```

| Setting                         | Where         | What it does                            |
| ------------------------------- | ------------- | --------------------------------------- |
| `RELAY_CONF_PUBKEY_HEX`         | desktop build | Public key of the built-in relay config |
| `EXPO_PUBLIC_RELAY_CONF_PUBKEY` | mobile build  | Same, for mobile                        |
| `APPLE_TEAM_ID`                 | iOS build     | Your Apple developer team               |

If you set a relay key, also set `relay: true` in `packages/domain/src/constants/features.ts`.

The code is explained in [docs/architecture.md](docs/architecture.md).

## License

See [LICENSE](LICENSE) and [NOTICE](NOTICE).
