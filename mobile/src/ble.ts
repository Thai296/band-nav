// BLE side of the background test. The band is normally already connected to
// the iPhone through Mi Fitness and then stops advertising, so we first ask iOS
// for peripherals it already holds that expose the Xiaomi service (0xFE95), and
// only fall back to a scan when none is found.
//
// This test never writes to the band and never authenticates: it only keeps a
// connection open and reads its signal strength (RSSI) as a heartbeat.
import { BleManager, Device, State } from 'react-native-ble-plx';

import { logEvent } from './log';

export const XIAOMI_SERVICE = '0000fe95-0000-1000-8000-00805f9b34fb';
const NAME_HINTS = ['band', 'xiaomi'];

let band: Device | null = null;

export const bleManager = new BleManager({
  // State restoration lets iOS relaunch the app for BLE events after it was
  // suspended or killed by the system.
  restoreStateIdentifier: 'bandnav-ble',
  restoreStateFunction: (restored) => {
    const devices = restored?.connectedPeripherals ?? [];
    void logEvent('INFO', `ble restored, peripherals=${devices.length}`);
    if (devices.length > 0) {
      band = devices[0];
      watchDisconnect(band);
    }
  },
});

function watchDisconnect(device: Device): void {
  device.onDisconnected((error) => {
    void logEvent('BLE_FAIL', `disconnected ${error?.message ?? ''}`.trim());
    band = null;
  });
}

function looksLikeBand(d: Device): boolean {
  const name = (d.localName ?? d.name ?? '').toLowerCase();
  return NAME_HINTS.some((h) => name.includes(h)) || (d.serviceUUIDs ?? []).includes(XIAOMI_SERVICE);
}

async function waitPoweredOn(): Promise<void> {
  const state = await bleManager.state();
  if (state === State.PoweredOn) return;
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      sub.remove();
      reject(new Error(`Bluetooth state is ${state}`));
    }, 10_000);
    const sub = bleManager.onStateChange((s) => {
      if (s === State.PoweredOn) {
        clearTimeout(timer);
        sub.remove();
        resolve();
      }
    }, true);
  });
}

async function scanForBand(seconds: number): Promise<Device | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      bleManager.stopDeviceScan();
      resolve(null);
    }, seconds * 1000);
    bleManager.startDeviceScan(null, null, (error, device) => {
      if (error) {
        clearTimeout(timer);
        bleManager.stopDeviceScan();
        void logEvent('ERR', `scan ${error.message}`);
        resolve(null);
        return;
      }
      if (device && looksLikeBand(device)) {
        clearTimeout(timer);
        bleManager.stopDeviceScan();
        resolve(device);
      }
    });
  });
}

/** Finds the band (already-connected first, then a 10 s scan) and connects. */
export async function connectBand(): Promise<string> {
  await waitPoweredOn();

  let candidate: Device | null = null;
  const held = await bleManager.connectedDevices([XIAOMI_SERVICE]);
  if (held.length > 0) {
    candidate = held[0];
    await logEvent('INFO', `found via connectedDevices: ${candidate.name ?? candidate.id}`);
  } else {
    await logEvent('INFO', 'no held peripheral with 0xFE95, scanning 10 s');
    candidate = await scanForBand(10);
  }
  if (!candidate) {
    await logEvent('ERR', 'band not found');
    return 'Band not found. Open Mi Fitness once so the band connects, then retry.';
  }

  const connected = await bleManager.connectToDevice(candidate.id, { timeout: 15_000 });
  band = connected;
  watchDisconnect(connected);
  await logEvent('INFO', `connected ${connected.name ?? connected.id}`);
  await heartbeat();
  return `Connected: ${connected.name ?? connected.id}`;
}

/** Reads RSSI once. Called from the location task, so it also runs in the background. */
export async function heartbeat(): Promise<void> {
  if (!band) return;
  try {
    const d = await bleManager.readRSSIForDevice(band.id);
    await logEvent('BLE', `rssi=${d.rssi ?? '?'}`);
  } catch (e) {
    await logEvent('BLE_FAIL', e instanceof Error ? e.message : String(e));
  }
}

export function isBandConnected(): boolean {
  return band !== null;
}

export async function disconnectBand(): Promise<void> {
  if (band) {
    const id = band.id;
    band = null;
    await bleManager.cancelDeviceConnection(id).catch(() => undefined);
    await logEvent('INFO', 'disconnected by user');
  }
}
