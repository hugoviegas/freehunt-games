import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { ClaimRunnerProvider, useClaimRunner } from '../components/ClaimRunnerProvider';
import { getRepos } from '../db';
import { runCheckWithDefaults } from '../services/checker';
import { configureNotifications } from '../services/notifications';
import { scheduleChecks } from '../services/scheduler'; // also registers the background task
import { colors } from '../theme';

configureNotifications();

/** Runs one check (and claims) when the app opens, since claiming needs the foreground. */
function LaunchCheck() {
  const claimRunner = useClaimRunner();
  useEffect(() => {
    runCheckWithDefaults({ claimRunner }).catch((e) => console.warn('Launch check failed', e));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}

export default function RootLayout() {
  useEffect(() => {
    (async () => {
      const { settings } = await getRepos();
      await scheduleChecks((await settings.getAll()).checkIntervalHours);
    })().catch((e) => console.warn('Could not schedule background checks', e));
  }, []);

  return (
    <ClaimRunnerProvider>
      <LaunchCheck />
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.bg },
          headerTintColor: colors.text,
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="diagnostics" options={{ title: 'Diagnostics' }} />
        <Stack.Screen name="connect/[storeId]" options={{ title: 'Connect store', presentation: 'modal' }} />
      </Stack>
    </ClaimRunnerProvider>
  );
}
