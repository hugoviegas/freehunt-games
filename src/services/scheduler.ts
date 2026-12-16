import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';

import { runCheckWithDefaults } from './checker';

export const CHECK_TASK_NAME = 'freehunt-check-free-games';

/**
 * Must run at module scope (imported by the root layout) so the OS can start the task headless.
 */
TaskManager.defineTask(CHECK_TASK_NAME, async () => {
  try {
    await runCheckWithDefaults();
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

/**
 * (Re)schedules periodic checks. The OS decides the real run time: intervals are a
 * minimum, and iOS in particular may run tasks far less often than requested.
 */
export async function scheduleChecks(intervalHours: number): Promise<void> {
  const status = await BackgroundTask.getStatusAsync();
  if (status !== BackgroundTask.BackgroundTaskStatus.Available) return;
  if (await TaskManager.isTaskRegisteredAsync(CHECK_TASK_NAME)) {
    await BackgroundTask.unregisterTaskAsync(CHECK_TASK_NAME);
  }
  await BackgroundTask.registerTaskAsync(CHECK_TASK_NAME, {
    minimumInterval: Math.max(15, Math.round(intervalHours * 60)),
  });
}
