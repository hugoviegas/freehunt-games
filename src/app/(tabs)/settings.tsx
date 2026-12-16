import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Switch, View } from 'react-native';

import { Body, Button, Card, Muted, Screen, Title } from '../../components';
import { DEFAULT_SETTINGS, getRepos, type AppSettings } from '../../db';
import { useRepoData } from '../../hooks/useRepos';
import { requestNotificationPermission } from '../../services/notifications';
import { scheduleChecks } from '../../services/scheduler';
import { colors, spacing } from '../../theme';

const INTERVALS = [1, 3, 6, 12, 24];

export default function SettingsScreen() {
  const router = useRouter();
  const { data, reload } = useRepoData<AppSettings>((r) => r.settings.getAll(), DEFAULT_SETTINGS);

  async function setInterval(hours: number) {
    await (await getRepos()).settings.update({ checkIntervalHours: hours });
    await scheduleChecks(hours).catch(() => undefined);
    await reload();
  }

  async function setNotifications(enabled: boolean) {
    const allowed = enabled ? await requestNotificationPermission() : false;
    await (await getRepos()).settings.update({ notificationsEnabled: enabled && allowed });
    await reload();
  }

  return (
    <Screen>
      <Card>
        <Title>Check interval</Title>
        <Muted>
          How often FreeHunt looks for free games. The OS decides the exact time, so checks may run
          less often than requested.
        </Muted>
        <View style={styles.chips}>
          {INTERVALS.map((h) => {
            const active = data.checkIntervalHours === h;
            return (
              <Pressable
                key={h}
                accessibilityRole="button"
                onPress={() => setInterval(h)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Body style={active ? styles.chipTextActive : undefined}>{h}h</Body>
              </Pressable>
            );
          })}
        </View>
      </Card>
      <Card>
        <View style={styles.row}>
          <View style={styles.flex}>
            <Title>Notifications</Title>
            <Muted>Local notifications when a game is claimed.</Muted>
          </View>
          <Switch value={data.notificationsEnabled} onValueChange={setNotifications} />
        </View>
      </Card>
      <Card>
        <Title>Diagnostics</Title>
        <Muted>See what the app did during checks and claims, to report problems.</Muted>
        <Button title="Open diagnostics" variant="secondary" onPress={() => router.push('/diagnostics')} />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipTextActive: { color: colors.onAccent, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
});
