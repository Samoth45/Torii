import { describe, expect, it } from 'vitest';

import { COVER_SIGNATURE_LENGTH, signCoverPath, verifyCoverSignature } from './cover-signature.js';

const secret = 'test-image-proxy-secret-0123456789abcdef';
const mangaId = 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d';
const fileName = 'f0e1d2c3-b4a5-4968-8776-655443322110.jpg';

describe('cover signature', () => {
  it('[ADR-018] signs {mangaId}/{fileName} with HMAC-SHA256 truncated to 128 bits, base64url', async () => {
    // Reference value from Node: createHmac('sha256', secret).update(path).digest()
    // .subarray(0, 16).toString('base64url')
    const expected = 'I5VeL9xicYh4tMRmfKzy9Q';

    const signature = await signCoverPath(secret, mangaId, fileName);

    expect(signature).toBe(expected);
    expect(signature).toHaveLength(COVER_SIGNATURE_LENGTH);
  });

  it('[ADR-018] accepts only the signature of this path with this secret', async () => {
    const signature = await signCoverPath(secret, mangaId, fileName);
    const tampered = `${signature.slice(0, -1)}${signature.endsWith('A') ? 'B' : 'A'}`;

    await expect(verifyCoverSignature(secret, mangaId, fileName, signature)).resolves.toBe(true);
    await expect(verifyCoverSignature(secret, mangaId, fileName, tampered)).resolves.toBe(false);
    await expect(
      verifyCoverSignature('another-secret', mangaId, fileName, signature),
    ).resolves.toBe(false);
    await expect(
      verifyCoverSignature(secret, mangaId, fileName.replace('.jpg', '.png'), signature),
    ).resolves.toBe(false);
    await expect(verifyCoverSignature(secret, mangaId, fileName, signature.slice(1))).resolves.toBe(
      false,
    );
    await expect(verifyCoverSignature(secret, mangaId, fileName, `${signature}=`)).resolves.toBe(
      false,
    );
  });
});
