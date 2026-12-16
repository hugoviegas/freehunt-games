import { useState } from 'react';

import { useClaimRunner } from '../../components/ClaimRunnerProvider';
import { Button, Card, ClaimItem, EmptyState, Muted, Screen, Title } from '../../components';
import { LAST_CHECK_KEY } from '../../db';
import { useRepoData } from '../../hooks/useRepos';
import { runCheckWithDefaults } from '../../services/checker';
import { createAdapters } from '../../stores/registry';

export default function HomeScreen() {
  const claimRunner = useClaimRunner();
  const [checking, setChecking] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const { data, reload } = useRepoData(
    async (repos) => {
      const adapters = createAdapters(repos.accounts);
      const connected = (
        await Promise.all(adapters.map(async (a) => ((await a.isLoggedIn()) ? a.name : null)))
      ).filter((n): n is string => n !== null);
      const expired = (await repos.accounts.list()).filter((a) => a.needsReconnect).map((a): string => a.storeId);
      return {
        expired,
        connected,
        total: adapters.length,
        recent: await repos.claims.list(5),
        lastCheck: await repos.settings.get(LAST_CHECK_KEY),
      };
    },
    { expired: [] as string[], connected: [] as string[], total: 4, recent: [], lastCheck: null as string | null },
  );

  async function checkNow() {
    setChecking(true);
    setMessage(null);
    try {
      const s = await runCheckWithDefaults({ claimRunner });
      setMessage(
        s.checkedStores === 0
          ? 'No connected stores to check. Connect one in the Stores tab.'
          : `Checked ${s.checkedStores} store(s), found ${s.gamesFound} free game(s), claimed ${s.results.filter((r) => r.status === 'claimed').length}.`,
      );
      await reload();
    } catch (e) {
      setMessage(`Check failed: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setChecking(false);
    }
  }

  return (
    <Screen>
      <Card>
        <Title>Connected stores</Title>
        <Muted>
          {data.connected.length} of {data.total}
          {data.connected.length ? ` · ${data.connected.join(', ')}` : ''}
        </Muted>
        <Muted>
          Last check: {data.lastCheck ? new Date(data.lastCheck).toLocaleString() : 'never'}
        </Muted>
        {data.expired.length > 0 ? (
          <Muted>Reconnect needed: {data.expired.join(', ')} (Stores tab).</Muted>
        ) : null}
        <Button title="Check now" onPress={checkNow} loading={checking} />
        {message ? <Muted>{message}</Muted> : null}
      </Card>

      <Title>Latest claims</Title>
      {data.recent.length === 0 ? (
        <EmptyState title="Nothing claimed yet" hint="Claims will show up here." />
      ) : (
        data.recent.map((c) => <ClaimItem key={c.id} claim={c} />)
      )}
    </Screen>
  );
}
