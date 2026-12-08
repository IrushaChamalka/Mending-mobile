import { resolveMediaUrl } from '../mediaUrl';

const API = 'http://3.88.233.218:3000';

describe('resolveMediaUrl', () => {
  it('passes S3 URLs and data: URIs through', () => {
    const s3 = 'https://bucket.s3.amazonaws.com/user00006/order/sheet.jpg';
    expect(resolveMediaUrl(s3, API)).toBe(s3);
    expect(resolveMediaUrl('data:image/png;base64,AAAA', API)).toBe('data:image/png;base64,AAAA');
  });

  it('puts a relative upload path on the API origin', () => {
    expect(resolveMediaUrl('/uploads/signatures/a.jpg', API)).toBe(
      'http://3.88.233.218:3000/uploads/signatures/a.jpg',
    );
    expect(resolveMediaUrl('/uploads/a.jpg', 'https://api.example.com/base')).toBe(
      'https://api.example.com/uploads/a.jpg',
    );
  });

  it('moves a local-storage URL built on localhost to the API origin', () => {
    expect(resolveMediaUrl('http://localhost:3000/uploads/profile/u.png?v=2', API)).toBe(
      'http://3.88.233.218:3000/uploads/profile/u.png?v=2',
    );
    expect(resolveMediaUrl('http://127.0.0.1:3000/uploads/a.jpg', API)).toBe(
      'http://3.88.233.218:3000/uploads/a.jpg',
    );
  });

  it('leaves other localhost paths and real hosts alone', () => {
    expect(resolveMediaUrl('http://localhost:3000/other/a.jpg', API)).toBe(
      'http://localhost:3000/other/a.jpg',
    );
    expect(resolveMediaUrl('https://cdn.example.com/uploads/a.jpg', API)).toBe(
      'https://cdn.example.com/uploads/a.jpg',
    );
  });

  it('turns blanks into null', () => {
    expect(resolveMediaUrl(null, API)).toBeNull();
    expect(resolveMediaUrl('  ', API)).toBeNull();
    expect(resolveMediaUrl(undefined, API)).toBeNull();
  });
});
