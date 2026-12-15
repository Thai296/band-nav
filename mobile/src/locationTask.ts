// Background location task. It must be defined at module load time (imported
// from index.ts before the app registers), because iOS can relaunch the app in
// the background just to deliver locations to this task.
//
// Location updates are what keep the app alive while the iPhone is locked, so
// the BLE heartbeat piggybacks on them instead of using timers.
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';

import { heartbeat } from './ble';
import { logEvent } from './log';

export const LOCATION_TASK = 'bandnav-location';

const LOC_LOG_EVERY_MS = 5_000;
const BLE_EVERY_MS = 15_000;
let lastLocLog = 0;
let lastBle = 0;

TaskManager.defineTask<{ locations: Location.LocationObject[] }>(LOCATION_TASK, async ({ data, error }) => {
  if (error) {
    await logEvent('ERR', `location task: ${error.message}`);
    return;
  }
  const latest = data?.locations?.[data.locations.length - 1];
  if (!latest) return;

  const now = Date.now();
  if (now - lastLocLog >= LOC_LOG_EVERY_MS) {
    lastLocLog = now;
    const acc = Math.round(latest.coords.accuracy ?? -1);
    const speed = latest.coords.speed == null ? '?' : (latest.coords.speed * 3.6).toFixed(1);
    await logEvent('LOC', `acc=${acc}m speed=${speed}km/h n=${data.locations.length}`);
  }
  if (now - lastBle >= BLE_EVERY_MS) {
    lastBle = now;
    await heartbeat();
  }
});

/** Asks When In Use first, then Always (iOS requires this order). */
export async function requestLocationPermissions(): Promise<string> {
  const fg = await Location.requestForegroundPermissionsAsync();
  if (fg.status !== 'granted') return `Foreground location: ${fg.status}`;
  const bg = await Location.requestBackgroundPermissionsAsync();
  return bg.status === 'granted'
    ? 'Location: Always granted'
    : `Background location: ${bg.status}. Set it to "Always" in Settings > BandNav > Location.`;
}

export async function startLocation(): Promise<void> {
  await Location.startLocationUpdatesAsync(LOCATION_TASK, {
    accuracy: Location.Accuracy.BestForNavigation,
    distanceInterval: 0,
    activityType: Location.LocationActivityType.OtherNavigation,
    pausesUpdatesAutomatically: false,
    showsBackgroundLocationIndicator: true,
  });
  await logEvent('INFO', 'location updates started');
}

export async function stopLocation(): Promise<void> {
  if (await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK)) {
    await Location.stopLocationUpdatesAsync(LOCATION_TASK);
    await logEvent('INFO', 'location updates stopped');
  }
}

export function isLocationRunning(): Promise<boolean> {
  return Location.hasStartedLocationUpdatesAsync(LOCATION_TASK);
}
