import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView, type WebViewNavigation } from 'react-native-webview';

import { Button, Muted } from '../../components';
import { getRepos } from '../../db';
import { detectLoginComplete, isLoginPage, LOGIN_CONFIG } from '../../stores/loginConfig';
import { STORE_IDS } from '../../stores/registry';
import type { StoreId } from '../../stores/types';
import { colors, spacing } from '../../theme';

export default function ConnectScreen() {
  const { storeId } = useLocalSearchParams<{ storeId: string }>();
  const router = useRouter();
  const sawLoginPage = useRef(false);
  const done = useRef(false);

  if (!STORE_IDS.includes(storeId as StoreId)) {
    return <Muted>Unknown store.</Muted>;
  }
  const id = storeId as StoreId;

  async function markConnected() {
    if (done.current) return;
    done.current = true;
    await (await getRepos()).accounts.setConnected(id, true);
    router.back();
  }

  async function onNavigate(nav: WebViewNavigation) {
    if (done.current || nav.loading) return;
    if (isLoginPage(id, nav.url)) sawLoginPage.current = true;
    if (detectLoginComplete(id, nav.url, sawLoginPage.current)) {
      done.current = true;
      await (await getRepos()).accounts.setConnected(id, true);
      router.back();
    }
  }

  return (
    <View style={styles.root}>
      <Stack.Screen options={{ title: `Connect ${id}` }} />
      <Muted style={styles.note}>
        You sign in on the official page. FreeHunt never sees or stores your password.
      </Muted>
      <View style={styles.manual}>
        <Muted>If you are signed in but this screen did not close by itself:</Muted>
        <Button title="I'm signed in" variant="secondary" onPress={markConnected} />
      </View>
      <WebView
        source={{ uri: LOGIN_CONFIG[id].loginUrl }}
        onNavigationStateChange={onNavigate}
        // Cookies/session live inside the WebView's own storage, nothing is read by the app.
        sharedCookiesEnabled
        thirdPartyCookiesEnabled
        domStorageEnabled
        incognito={false}
        style={styles.webview}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  note: { padding: spacing.md },
  manual: { paddingHorizontal: spacing.md, paddingBottom: spacing.md, gap: spacing.sm },
  webview: { flex: 1 },
});
