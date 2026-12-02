import { describe, expect, it } from 'vitest';
import { rmd160 } from '../core/rmd160';

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function utf8(s: string): Uint8Array {
  return new TextEncoder().encode(s);
}

describe('rmd160', () => {
  it('matches official RIPEMD-160 test vectors', () => {
    expect(toHex(rmd160(utf8('')))).toBe(
      '9c1185a5c5e9fc54612808977ee8f548b2258d31',
    );
    expect(toHex(rmd160(utf8('a')))).toBe(
      '0bdc9d2d256b3ee9daae347be6f4dc835a467ffe',
    );
    expect(toHex(rmd160(utf8('abc')))).toBe(
      '8eb208f7e05d987a9b044a8e98c6b087f15a0bfc',
    );
    expect(toHex(rmd160(utf8('message digest')))).toBe(
      '5d0689ef49d2fae572b881b123a85ffa21595f36',
    );
    expect(toHex(rmd160(utf8('abcdefghijklmnopqrstuvwxyz')))).toBe(
      'f71c27109c692c1b56bbdceb5b9d2865b3708dbc',
    );
    expect(
      toHex(
        rmd160(
          utf8(
            'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789',
          ),
        ),
      ),
    ).toBe('b0e20b6e3116640286ed3a87a5713079b21f5189');
  });

  it('handles 55, 56, 63, 64, and 65 byte padding boundaries', () => {
    const vectors: [number, string][] = [
      [55, '0d8a8c9063a48576a7c97e9f95253a6e53ff6765'],
      [56, 'e72334b46c83cc70bef979e15453706c95b888be'],
      [63, 'e640041293fe663b9bf3f8c21ffecac03819e6b2'],
      [64, '9dfb7d374ad924f3f88de96291c33e9abed53e32'],
      [65, '99724bb11811e7166af38f671b6a082d8ab4960b'],
    ];
    for (const [len, expected] of vectors) {
      expect(toHex(rmd160(utf8('a'.repeat(len))))).toBe(expected);
    }
  });
});
