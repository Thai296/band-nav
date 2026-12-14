# band-nav

Personal hobby project: turn-by-turn directions and a small map on a Xiaomi Smart Band (10/11)
from an iPhone, without Android and without paid accounts.

Not affiliated with or endorsed by Xiaomi.

## Layout

| Path | What |
|---|---|
| `tools/ble-probe/` | Windows/Python (`bleak`) probe: scan the band and dump its GATT services. Read-only. |
| `mobile/` | Expo (React Native, TypeScript) iOS app. |
| `.github/workflows/ios-unsigned.yml` | Builds an **unsigned** `.ipa` on a GitHub macOS runner. |

## Build the iOS app without a Mac

1. Push to `main` (or run the workflow by hand: Actions → *iOS unsigned IPA* → Run workflow).
2. Download the `BandNav-unsigned-ipa` artifact.
3. Sign and install it with Sideloadly, AltStore or SideStore and a free Apple ID.
   Free signing expires after 7 days; SideStore can refresh on the phone.

## BLE probe

```
cd tools/ble-probe
python -m venv .venv
.venv\Scripts\python -m pip install bleak
.venv\Scripts\python probe.py scan
.venv\Scripts\python probe.py dump <ADDRESS>
```

## Rules for this repo

- Never commit a band pairing key, a Mi Fitness database or any personal data.
- The band protocol is reverse-engineered. Do not copy code from AGPL projects (e.g. Gadgetbridge)
  into this repo; write it from the protocol description instead.
