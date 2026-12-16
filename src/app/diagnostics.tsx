import { useState } from 'react';
import { Share } from 'react-native';

import { Body, Button, Card, EmptyState, Muted, Screen } from '../components';
import { useRepoData } from '../hooks/useRepos';
import { getRepos, type LogEvent } from '../db';
import { formatLog } from '../services/formatLog';

export default function DiagnosticsScreen() {
  const { data, reload } = useRepoData<LogEvent[]>((r) => r.events.list(200), []);
  const [busy, setBusy] = useState(false);

  async function clear() {
    setBusy(true);
    await (await getRepos()).events.clear();
    await reload();
    setBusy(false);
  }

  return (
    <Screen>
      <Card>
        <Muted>
          Shows what FreeHunt did while checking and claiming: pages visited (without query strings),
          outcomes and errors. It never contains passwords. Review it before sharing; stores&apos;
          button labels may include your account name.
        </Muted>
        <Button
          title="Share log"
          variant="secondary"
          disabled={data.length === 0}
          onPress={() => void Share.share({ message: formatLog(data) })}
        />
        <Button title="Clear log" variant="secondary" loading={busy} onPress={clear} />
      </Card>
      {data.length === 0 ? (
        <EmptyState title="Log is empty" hint="Run Check now on the Home tab to generate entries." />
      ) : (
        data.map((e) => (
          <Card key={e.id}>
            <Muted>
              {new Date(e.ts).toLocaleString()} · {e.level}
              {e.storeId ? ` · ${e.storeId}` : ''}
            </Muted>
            <Body>{e.message}</Body>
          </Card>
        ))
      )}
    </Screen>
  );
}
