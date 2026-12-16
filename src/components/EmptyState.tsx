import { Card } from './Card';
import { Body, Muted } from './Text';

export function EmptyState({ title, hint }: { title: string; hint?: string }) {
  return (
    <Card>
      <Body>{title}</Body>
      {hint ? <Muted>{hint}</Muted> : null}
    </Card>
  );
}
