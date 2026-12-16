import { ClaimItem, EmptyState, Screen } from '../../components';
import { useRepoData } from '../../hooks/useRepos';

export default function HistoryScreen() {
  const { data, error } = useRepoData((repos) => repos.claims.list(200), []);
  return (
    <Screen>
      {error ? <EmptyState title="Could not load history" hint={error} /> : null}
      {data.length === 0 && !error ? (
        <EmptyState title="No claims yet" hint="Games claimed by FreeHunt will be listed here." />
      ) : (
        data.map((c) => <ClaimItem key={c.id} claim={c} />)
      )}
    </Screen>
  );
}
