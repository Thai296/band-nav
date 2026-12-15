// Append-only event log on the phone, used to measure whether the app keeps
// running in the background. No coordinates are written: only timestamps,
// accuracy, speed and BLE signal strength, so a shared log reveals no location.
import { File, Paths } from 'expo-file-system';

export type EventKind = 'LOC' | 'BLE' | 'BLE_FAIL' | 'APP' | 'INFO' | 'ERR';

const logFile = new File(Paths.document, 'bg-test.log');

function ensureFile(): void {
  if (!logFile.exists) {
    logFile.create();
  }
}

export async function logEvent(kind: EventKind, detail = ''): Promise<void> {
  try {
    ensureFile();
    const line = `${new Date().toISOString()}\t${kind}\t${detail}\n`;
    await logFile.write(line, { append: true });
  } catch (e) {
    console.warn('logEvent failed', e);
  }
}

export async function readLog(): Promise<string> {
  ensureFile();
  return logFile.text();
}

export async function clearLog(): Promise<void> {
  if (logFile.exists) {
    logFile.delete();
  }
  ensureFile();
}

export function logUri(): string {
  return logFile.uri;
}

export type LogStats = {
  firstAt: Date | null;
  lastAt: Date | null;
  locCount: number;
  bleOk: number;
  bleFail: number;
  maxLocGapSec: number;
  maxBleGapSec: number;
  lastLocAt: Date | null;
  lastBleAt: Date | null;
  lastRssi: string | null;
  backgroundEntries: number;
};

// Largest gap between consecutive events of one kind. A long gap while the
// phone was locked means iOS suspended the app.
function maxGapSec(times: number[]): number {
  let max = 0;
  for (let i = 1; i < times.length; i++) {
    max = Math.max(max, (times[i] - times[i - 1]) / 1000);
  }
  return Math.round(max);
}

export function computeStats(text: string): LogStats {
  const loc: number[] = [];
  const ble: number[] = [];
  let bleFail = 0;
  let backgroundEntries = 0;
  let lastRssi: string | null = null;
  let first: number | null = null;
  let last: number | null = null;

  for (const raw of text.split('\n')) {
    const [ts, kind, detail = ''] = raw.split('\t');
    const t = Date.parse(ts);
    if (Number.isNaN(t)) continue;
    first ??= t;
    last = t;
    if (kind === 'LOC') loc.push(t);
    if (kind === 'BLE') {
      ble.push(t);
      lastRssi = detail;
    }
    if (kind === 'BLE_FAIL') bleFail++;
    if (kind === 'APP' && detail.startsWith('background')) backgroundEntries++;
  }

  return {
    firstAt: first === null ? null : new Date(first),
    lastAt: last === null ? null : new Date(last),
    locCount: loc.length,
    bleOk: ble.length,
    bleFail,
    maxLocGapSec: maxGapSec(loc),
    maxBleGapSec: maxGapSec(ble),
    lastLocAt: loc.length ? new Date(loc[loc.length - 1]) : null,
    lastBleAt: ble.length ? new Date(ble[ble.length - 1]) : null,
    lastRssi,
    backgroundEntries,
  };
}
