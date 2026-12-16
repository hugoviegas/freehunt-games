import { useRouter } from 'expo-router';

import { Muted, Screen, StoreCard } from '../../components';
import { useRepoData } from '../../hooks/useRepos';
import { createAdapters } from '../../stores/registry';
import type { StoreId } from '../../stores/types';

interface Row {
  id: StoreId;
  name: string;
  connected: boolean;
  connectedAt: string | null;
  needsReconnect: boolean;
}

export default function StoresScreen() {
  const router = useRouter();
  const { data, reload } = useRepoData<Row[]>(async (repos) => {
    const accounts = await repos.accounts.list();
    return Promise.all(
      createAdapters(repos.accounts).map(async (a) => ({
        id: a.id,
        name: a.name,
        connected: await a.isLoggedIn(),
        connectedAt: accounts.find((x) => x.storeId === a.id)?.connectedAt ?? null,
        needsReconnect: accounts.find((x) => x.storeId === a.id)?.needsReconnect ?? false,
      })),
    );
  }, []);

  async function disconnect(id: StoreId) {
    const { getRepos } = await import('../../db');
    await (await getRepos()).accounts.setConnected(id, false);
    await reload();
  }

  return (
    <Screen>
      <Muted>
        Sign in on each store&apos;s official page. FreeHunt never sees or stores your password.
      </Muted>
      {data.map((s) => (
        <StoreCard
          key={s.id}
          name={s.name}
          connected={s.connected}
          connectedAt={s.connectedAt}
          needsReconnect={s.needsReconnect}
          onConnect={() => router.push({ pathname: '/connect/[storeId]', params: { storeId: s.id } })}
          onDisconnect={() => disconnect(s.id)}
        />
      ))}
    </Screen>
  );
}
