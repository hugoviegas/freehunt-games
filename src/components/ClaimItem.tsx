import type { ClaimRecord } from '../db';
import { Card } from './Card';
import { Body, Muted } from './Text';

const STATUS_LABEL: Record<ClaimRecord['status'], string> = {
  claimed: 'Claimed',
  already_owned: 'Already owned',
  failed: 'Failed',
  not_implemented: 'Not implemented',
  requires_app: 'Waiting for app',
};

export function ClaimItem({ claim }: { claim: ClaimRecord }) {
  return (
    <Card>
      <Body>{claim.title}</Body>
      <Muted>
        {claim.storeId.toUpperCase()} · {STATUS_LABEL[claim.status]} ·{' '}
        {new Date(claim.claimedAt).toLocaleString()}
      </Muted>
      {claim.message ? <Muted>{claim.message}</Muted> : null}
    </Card>
  );
}
