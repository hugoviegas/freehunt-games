import { StyleSheet, View } from 'react-native';

import { colors } from '../theme';
import { Button } from './Button';
import { Card } from './Card';
import { Body, Muted } from './Text';

interface Props {
  name: string;
  connected: boolean;
  connectedAt?: string | null;
  onConnect: () => void;
  onDisconnect: () => void;
}

export function StoreCard({ name, connected, connectedAt, onConnect, onDisconnect }: Props) {
  return (
    <Card>
      <View style={styles.row}>
        <Body style={styles.name}>{name}</Body>
        <View style={[styles.dot, { backgroundColor: connected ? colors.accent : colors.danger }]} />
        <Muted>{connected ? 'Connected' : 'Disconnected'}</Muted>
      </View>
      {connected && connectedAt ? (
        <Muted>Since {new Date(connectedAt).toLocaleDateString()}</Muted>
      ) : null}
      {connected ? (
        <Button title="Disconnect" variant="secondary" onPress={onDisconnect} />
      ) : (
        <Button title="Connect" onPress={onConnect} />
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { flex: 1, fontWeight: '600', fontSize: 17 },
  dot: { width: 10, height: 10, borderRadius: 5 },
});
