// Signature of the MangaDex cover relay URLs (D-45, ADR-018 amended by V-07, specs 7.6).
// The API signs `{mangaId}/{fileName}` for the works it accepts (T-305), the relay route of the
// front checks it (T-107): `/img/md/{sig}/{mangaId}/{fileName}.{256|512}.jpg`.
// sig = base64url(first 16 bytes of HMAC-SHA256(IMAGE_PROXY_SECRET, `{mangaId}/{fileName}`)).
// Web Crypto: the same code runs in Node and in browsers.

/** 16 bytes (128 bits) in base64url without padding. */
export const COVER_SIGNATURE_LENGTH = 22;
const SIGNATURE_BYTES = 16;
const BASE64URL = /^[A-Za-z0-9_-]+$/;

export const COVER_SIZES = [256, 512] as const;
export type CoverSize = (typeof COVER_SIZES)[number];

// Minimal types of the Web Crypto and Encoding APIs: packages/shared has neither DOM nor Node types.
interface HmacSubtle {
  importKey(
    format: 'raw',
    keyData: Uint8Array,
    algorithm: { name: 'HMAC'; hash: 'SHA-256' },
    extractable: false,
    usages: ['sign'],
  ): Promise<unknown>;
  sign(algorithm: 'HMAC', key: unknown, data: Uint8Array): Promise<ArrayBuffer>;
}
interface WebGlobals {
  crypto: { subtle: HmacSubtle };
  TextEncoder: new () => { encode(input: string): Uint8Array };
  btoa(data: string): string;
}
const web = globalThis as unknown as WebGlobals;

const encode = (text: string): Uint8Array => new web.TextEncoder().encode(text);

const toBase64Url = (bytes: Uint8Array): string =>
  web
    .btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '');

export const signCoverPath = async (
  secret: string,
  mangaId: string,
  fileName: string,
): Promise<string> => {
  const key = await web.crypto.subtle.importKey(
    'raw',
    encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const mac = await web.crypto.subtle.sign('HMAC', key, encode(`${mangaId}/${fileName}`));
  return toBase64Url(new Uint8Array(mac, 0, SIGNATURE_BYTES));
};

/** Constant-time comparison: the time does not depend on how many characters match. */
export const verifyCoverSignature = async (
  secret: string,
  mangaId: string,
  fileName: string,
  signature: string,
): Promise<boolean> => {
  if (signature.length !== COVER_SIGNATURE_LENGTH || !BASE64URL.test(signature)) return false;
  const expected = await signCoverPath(secret, mangaId, fileName);
  let difference = 0;
  for (let i = 0; i < COVER_SIGNATURE_LENGTH; i += 1) {
    difference |= expected.charCodeAt(i) ^ signature.charCodeAt(i);
  }
  return difference === 0;
};

/** Relay path of a cover, as the API returns it in `imageUrl` (T-305). */
export const coverRelayPath = (
  signature: string,
  mangaId: string,
  fileName: string,
  size: CoverSize,
): string => `/img/md/${signature}/${mangaId}/${fileName}.${size}.jpg`;
