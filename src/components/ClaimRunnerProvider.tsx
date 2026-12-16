import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';

import { parseOutcome } from '../stores/webClaim';
import type { WebClaimOutcome, WebClaimRequest, WebClaimRunner } from '../stores/types';
import { colors, spacing } from '../theme';
import { Button } from './Button';
import { Body, Muted } from './Text';

interface Active {
  request: WebClaimRequest;
  resolve: (o: WebClaimOutcome) => void;
  key: number;
}

const ClaimRunnerContext = createContext<WebClaimRunner | null>(null);

/** Gives the app a WebClaimRunner that runs claims one at a time inside a visible modal WebView. */
export function ClaimRunnerProvider({ children }: { children: ReactNode }) {
  const [active, setActive] = useState<Active | null>(null);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const counter = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const finish = useCallback((a: Active, outcome: WebClaimOutcome) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setActive(null);
    a.resolve(outcome);
  }, []);

  const runner = useMemo<WebClaimRunner>(
    () => ({
      run: (request) => {
        const job = queue.current.then(
          () =>
            new Promise<WebClaimOutcome>((resolve) => {
              const a: Active = { request, resolve, key: ++counter.current };
              timer.current = setTimeout(
                () => finish(a, { status: 'failed', message: 'Timed out.' }),
                request.timeoutMs ?? 120_000,
              );
              setActive(a);
            }),
        );
        queue.current = job.catch(() => undefined);
        return job;
      },
    }),
    [finish],
  );

  const cancel = () => {
    if (active) finish(active, { status: 'failed', message: 'Cancelled.' });
  };
  const webview = active ? (
    <WebView
      key={active.key}
      source={{ uri: active.request.url }}
      injectedJavaScript={active.request.script}
      onMessage={(e) => finish(active, parseOutcome(e.nativeEvent.data))}
      sharedCookiesEnabled
      thirdPartyCookiesEnabled
      domStorageEnabled
      style={styles.webview}
    />
  ) : null;
  const hidden = active?.request.hidden === true;

  return (
    <ClaimRunnerContext.Provider value={runner}>
      {children}
      {hidden ? (
        <View pointerEvents="none" style={styles.hidden}>
          {webview}
        </View>
      ) : null}
      <Modal visible={active !== null && !hidden} animationType="slide" onRequestClose={cancel}>
        {active && !hidden ? (
          <View style={styles.root}>
            <View style={styles.header}>
              <Body>{active.request.title}</Body>
              <Muted>If a verification (captcha) appears, complete it. This closes by itself.</Muted>
              <Button title="Cancel" variant="secondary" onPress={cancel} />
            </View>
            {webview}
          </View>
        ) : null}
      </Modal>
    </ClaimRunnerContext.Provider>
  );
}

export function useClaimRunner(): WebClaimRunner {
  const r = useContext(ClaimRunnerContext);
  if (!r) throw new Error('useClaimRunner must be used inside ClaimRunnerProvider');
  return r;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, paddingTop: spacing.xl },
  header: { padding: spacing.md, gap: spacing.sm },
  webview: { flex: 1 },
  hidden: { position: 'absolute', width: 400, height: 800, opacity: 0, top: 0, left: 0 },
});
