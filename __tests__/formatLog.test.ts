import { formatLog } from '../src/services/formatLog';

describe('formatLog', () => {
  it('prints oldest first with level and store', () => {
    const out = formatLog([
      { id: 2, ts: '2026-01-02T00:00:00.000Z', level: 'error', storeId: 'gog', message: 'boom' },
      { id: 1, ts: '2026-01-01T00:00:00.000Z', level: 'info', storeId: null, message: 'hello' },
    ]);
    expect(out).toBe('2026-01-01T00:00:00.000Z INFO hello\n2026-01-02T00:00:00.000Z ERROR [gog] boom');
  });
});
