/** Strips query string and fragment: they can carry tokens or personal data. */
export function safeUrl(url: string): string {
  const m = /^(https?:\/\/[^/?#]+)([^?#]*)/i.exec(url);
  return m ? `${m[1]}${m[2]}` : '(non-http url)';
}
