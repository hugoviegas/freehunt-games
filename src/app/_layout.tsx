import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { getRepos } from '../db';
import { configureNotifications } from '../services/notifications';
import { scheduleChecks } from '../services/scheduler'; // also registers the background task
import { colors } from '../theme';

configureNotifications();

export default function RootLayout() {
  useEffect(() => {
    (async () => {
      const { settings } = await getRepos();
      await scheduleChecks((await settings.getAll()).checkIntervalHours);
    })().catch((e) => console.warn('Could not schedule background checks', e));
  }, []);

  return (
    <>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.bg },
          headerTintColor: colors.text,
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="connect/[storeId]" options={{ title: 'Connect store', presentation: 'modal' }} />
      </Stack>
    </>
  );
}
