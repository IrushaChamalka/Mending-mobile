import { mediaCacheKey } from '../mediaCacheKey';

describe('mediaCacheKey', () => {
  it('keys a pre-signed link by the object, so a re-signed link hits the same cache entry', () => {
    const first =
      'https://acc.r2.cloudflarestorage.com/bucket/orders/o1/signatures/e1/sheet.jpg?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Signature=abc';
    const second =
      'https://acc.r2.cloudflarestorage.com/bucket/orders/o1/signatures/e1/sheet.jpg?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Signature=def';
    expect(mediaCacheKey(first)).toBe(
      'https://acc.r2.cloudflarestorage.com/bucket/orders/o1/signatures/e1/sheet.jpg',
    );
    expect(mediaCacheKey(first)).toBe(mediaCacheKey(second));
  });

  it('keeps any other URL as its own key, query included', () => {
    const url = 'https://cdn.example.com/photo.jpg?v=2';
    expect(mediaCacheKey(url)).toBe(url);
    expect(mediaCacheKey('data:image/svg+xml;utf8,<svg/>')).toBe('data:image/svg+xml;utf8,<svg/>');
  });
});
