"""BLE probe for a Xiaomi Smart Band (phase 0 of band-nav).

Step 1: scan and list nearby bands (name match or Xiaomi service UUID 0xFE95).
Step 2: connect to one band and dump its GATT services and characteristics,
        reading the standard ones that are safe to read (device info, battery).

This script never writes to the band and never pairs or unpairs it, so it cannot
change the band's state or its pairing with Mi Fitness. Authentication with the
pairing key comes in a later step.

Usage:
    .venv\\Scripts\\python probe.py scan
    .venv\\Scripts\\python probe.py dump <ADDRESS>
"""

import asyncio
import sys

from bleak import BleakClient, BleakScanner

XIAOMI_SERVICE = "0000fe95-0000-1000-8000-00805f9b34fb"
NAME_HINTS = ("band", "xiaomi", "mi smart")

# Standard GATT characteristics that are safe to read.
READABLE_STANDARD = {
    "00002a00-0000-1000-8000-00805f9b34fb": "Device Name",
    "00002a19-0000-1000-8000-00805f9b34fb": "Battery Level",
    "00002a24-0000-1000-8000-00805f9b34fb": "Model Number",
    "00002a26-0000-1000-8000-00805f9b34fb": "Firmware Revision",
    "00002a28-0000-1000-8000-00805f9b34fb": "Software Revision",
    "00002a29-0000-1000-8000-00805f9b34fb": "Manufacturer Name",
}


def looks_like_band(name: str | None, service_uuids: list[str]) -> bool:
    lowered = (name or "").lower()
    return XIAOMI_SERVICE in service_uuids or any(h in lowered for h in NAME_HINTS)


async def scan(seconds: float = 10.0) -> None:
    print(f"Scanning for {seconds:.0f} s... keep the band awake (lift your wrist).")
    found = await BleakScanner.discover(timeout=seconds, return_adv=True)
    bands = [
        (dev, adv)
        for dev, adv in found.values()
        if looks_like_band(adv.local_name or dev.name, [u.lower() for u in adv.service_uuids])
    ]
    if not bands:
        print("No band found. Check that Bluetooth is on and the band is near the PC.")
        print(f"({len(found)} other BLE devices were seen.)")
        return
    for dev, adv in sorted(bands, key=lambda x: x[1].rssi, reverse=True):
        has_fe95 = "yes" if XIAOMI_SERVICE in [u.lower() for u in adv.service_uuids] else "no"
        print(f"{dev.address}  rssi={adv.rssi:>4}  fe95={has_fe95}  name={adv.local_name or dev.name}")
    print("\nNext: python probe.py dump <ADDRESS>")


def decode(uuid: str, data: bytes) -> str:
    if uuid.startswith("00002a19"):
        return f"{data[0]} %" if data else "(empty)"
    try:
        return data.decode("utf-8").strip("\x00")
    except UnicodeDecodeError:
        return data.hex()


async def dump(address: str) -> None:
    print(f"Connecting to {address}...")
    async with BleakClient(address, timeout=20) as client:
        print(f"Connected. MTU={client.mtu_size}\n")
        for service in client.services:
            print(f"[service] {service.uuid}  {service.description}")
            for char in service.characteristics:
                props = ",".join(char.properties)
                line = f"    [char] {char.uuid}  ({props})  {char.description}"
                label = READABLE_STANDARD.get(char.uuid.lower())
                if label and "read" in char.properties:
                    try:
                        value = await client.read_gatt_char(char)
                        line += f"\n           {label}: {decode(char.uuid.lower(), value)}"
                    except Exception as exc:  # the band may refuse reads before auth
                        line += f"\n           {label}: read failed ({exc.__class__.__name__})"
                print(line)
        print("\nDone. Disconnecting (the band stays paired with Mi Fitness).")


def main() -> None:
    if len(sys.argv) >= 2 and sys.argv[1] == "scan":
        asyncio.run(scan())
    elif len(sys.argv) >= 3 and sys.argv[1] == "dump":
        asyncio.run(dump(sys.argv[2]))
    else:
        print(__doc__)


if __name__ == "__main__":
    main()
