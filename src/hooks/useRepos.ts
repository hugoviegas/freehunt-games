import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { getRepos, type Repos } from '../db';

/** Runs `loader` against the repositories every time the screen gains focus. */
export function useRepoData<T>(loader: (repos: Repos) => Promise<T>, initial: T) {
  const [data, setData] = useState<T>(initial);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      setData(await loader(await getRepos()));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  return { data, error, reload };
}
