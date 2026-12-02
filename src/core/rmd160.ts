import { ripemd160 } from '@noble/hashes/legacy.js';

/**
 * Compute the 20-byte RIPEMD-160 digest of `data` using `@noble/hashes`.
 */
export function rmd160(data: Uint8Array): Uint8Array {
  return ripemd160(data);
}
