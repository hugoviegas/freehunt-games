import { safeUrl } from '../src/stores/safeUrl';

describe('safeUrl', () => {
  it('drops query string and fragment', () => {
    expect(safeUrl('https://store.epicgames.com/purchase?token=SECRET&x=1#frag')).toBe('https://store.epicgames.com/purchase');
    expect(safeUrl('https://gaming.amazon.com/')).toBe('https://gaming.amazon.com/');
    expect(safeUrl('https://a.com?secret=1')).toBe('https://a.com');
  });
  it('does not echo non-http urls', () => {
    expect(safeUrl('javascript:alert(1)')).toBe('(non-http url)');
  });
});
