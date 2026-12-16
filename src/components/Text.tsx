import { StyleSheet, Text as RNText, type TextProps } from 'react-native';

import { colors } from '../theme';

export function Title(props: TextProps) {
  return <RNText {...props} style={[styles.title, props.style]} />;
}
export function Body(props: TextProps) {
  return <RNText {...props} style={[styles.body, props.style]} />;
}
export function Muted(props: TextProps) {
  return <RNText {...props} style={[styles.muted, props.style]} />;
}

const styles = StyleSheet.create({
  title: { color: colors.text, fontSize: 18, fontWeight: '700' },
  body: { color: colors.text, fontSize: 15 },
  muted: { color: colors.muted, fontSize: 13 },
});
