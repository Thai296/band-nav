// Background test screen: start location + BLE, lock the phone for 10 minutes,
// come back and read the gaps. A max gap close to the logging interval
// (LOC 5 s, BLE 15 s) means the app stayed alive in the background.
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';

import { connectBand, disconnectBand, isBandConnected } from './src/ble';
import { clearLog, computeStats, LogStats, logEvent, readLog } from './src/log';
import { isLocationRunning, requestLocationPermissions, startLocation, stopLocation } from './src/locationTask';

function fmt(d: Date | null): string {
  return d ? d.toLocaleTimeString() : '-';
}

function verdict(s: LogStats): string {
  if (s.backgroundEntries === 0) return 'Not tested yet: lock the phone for 10 min, then come back.';
  const locOk = s.locCount > 0 && s.maxLocGapSec <= 30;
  const bleOk = s.bleOk > 0 && s.maxBleGapSec <= 60;
  return `Location in background: ${locOk ? 'PASS' : 'FAIL'}  |  BLE in background: ${bleOk ? 'PASS' : 'FAIL'}`;
}

function Button({ title, onPress }: { title: string; onPress: () => void }) {
  return (
    <Pressable style={({ pressed }) => [styles.button, pressed && styles.pressed]} onPress={onPress}>
      <Text style={styles.buttonText}>{title}</Text>
    </Pressable>
  );
}

export default function App() {
  const [status, setStatus] = useState('Ready');
  const [stats, setStats] = useState<LogStats | null>(null);
  const [tail, setTail] = useState('');
  const [running, setRunning] = useState(false);

  const refresh = useCallback(async () => {
    const text = await readLog();
    setStats(computeStats(text));
    setTail(text.trim().split('\n').slice(-15).join('\n'));
    setRunning(await isLocationRunning());
  }, []);

  useEffect(() => {
    void refresh();
    const sub = AppState.addEventListener('change', (state) => {
      void logEvent('APP', state).then(refresh);
    });
    return () => sub.remove();
  }, [refresh]);

  const run = (label: string, fn: () => Promise<string | void>) => async () => {
    setStatus(`${label}...`);
    try {
      const msg = await fn();
      setStatus(msg || `${label}: done`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      await logEvent('ERR', `${label}: ${msg}`);
      setStatus(`${label} failed: ${msg}`);
    }
    await refresh();
  };

  const shareLog = async () => {
    await Share.share({ message: await readLog() });
  };

  const stopAll = async () => {
    await stopLocation();
    await disconnectBand();
  };

  return (
    <View style={styles.container}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>BandNav background test</Text>
        <Text style={styles.status}>{status}</Text>

        <Button title="1. Allow location (Always)" onPress={run('Permissions', requestLocationPermissions)} />
        <Button title="2. Start location" onPress={run('Start location', startLocation)} />
        <Button title="3. Connect band" onPress={run('Connect band', connectBand)} />
        <Text style={styles.hint}>4. Lock the iPhone for 10 minutes, then open this app again.</Text>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>{stats ? verdict(stats) : '...'}</Text>
          {stats && (
            <>
              <Text style={styles.row}>
                Location running: {running ? 'yes' : 'no'} | band: {isBandConnected() ? 'connected' : 'no'}
              </Text>
              <Text style={styles.row}>
                Log from {fmt(stats.firstAt)} to {fmt(stats.lastAt)}
              </Text>
              <Text style={styles.row}>
                LOC events: {stats.locCount} | max gap: {stats.maxLocGapSec}s | last: {fmt(stats.lastLocAt)}
              </Text>
              <Text style={styles.row}>
                BLE ok: {stats.bleOk} | fail: {stats.bleFail} | max gap: {stats.maxBleGapSec}s | last:{' '}
                {fmt(stats.lastBleAt)} ({stats.lastRssi ?? '-'})
              </Text>
              <Text style={styles.row}>Times sent to background: {stats.backgroundEntries}</Text>
            </>
          )}
        </View>

        <View style={styles.inline}>
          <Button title="Refresh" onPress={() => void refresh()} />
          <Button title="Share log" onPress={() => void shareLog()} />
        </View>
        <View style={styles.inline}>
          <Button title="Stop all" onPress={run('Stop', stopAll)} />
          <Button title="Clear log" onPress={run('Clear log', clearLog)} />
        </View>

        <Text style={styles.cardTitle}>Last log lines</Text>
        <Text style={styles.log}>{tail || '(empty)'}</Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f1115' },
  content: { padding: 16, paddingTop: 64, gap: 10 },
  title: { color: '#fff', fontSize: 22, fontWeight: '700' },
  status: { color: '#9ecbff', fontSize: 14 },
  hint: { color: '#c9d1d9', fontSize: 14, marginVertical: 4 },
  button: { backgroundColor: '#2f6feb', borderRadius: 10, paddingVertical: 12, paddingHorizontal: 14, flexGrow: 1 },
  pressed: { opacity: 0.7 },
  buttonText: { color: '#fff', fontSize: 15, fontWeight: '600', textAlign: 'center' },
  card: { backgroundColor: '#161b22', borderRadius: 12, padding: 12, gap: 4 },
  cardTitle: { color: '#fff', fontSize: 15, fontWeight: '700' },
  row: { color: '#c9d1d9', fontSize: 13 },
  inline: { flexDirection: 'row', gap: 10 },
  log: { color: '#8b949e', fontSize: 11, fontFamily: 'Menlo' },
});
