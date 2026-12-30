import {
  buildOtpAuthUri,
  decryptSensitiveText,
  encryptSensitiveText,
  generateTotpCode,
  generateTotpSecret,
  hashPassword,
  hashSecretToken,
  maskIdentifier,
  normalizeEmail,
  normalizePhone,
  verifyPassword,
  verifyTotpCode,
} from './crypto.util';

describe('Auth crypto & normalization utilities', () => {
  it('hashes and verifies passwords with Argon2id', async () => {
    const hash = await hashPassword('Dukaamo#2026');
    expect(hash.startsWith('$argon2id$')).toBe(true);
    await expect(verifyPassword(hash, 'Dukaamo#2026')).resolves.toBe(true);
    await expect(verifyPassword(hash, 'wrong-password')).resolves.toBe(false);
  });

  it('encrypts and decrypts sensitive TOTP secrets with AES-256-GCM', () => {
    const secret = generateTotpSecret();
    const key = 'test_mfa_encryption_key_32_characters';
    const encrypted = encryptSensitiveText(secret, key);

    expect(encrypted).not.toContain(secret);
    expect(decryptSensitiveText(encrypted, key)).toBe(secret);
  });

  it('generates and verifies RFC 6238 TOTP codes within valid time window', () => {
    const secret = generateTotpSecret();
    const uri = buildOtpAuthUri({
      issuer: 'DUKAAMO Admin',
      accountLabel: 'admin@dukaamo.so',
      secret,
    });
    expect(uri).toContain('otpauth://totp/');
    expect(uri).toContain(`secret=${secret}`);

    const now = 1_760_000_000_000;
    const code = generateTotpCode(secret, now);
    expect(code).toMatch(/^\d{6}$/);
    expect(verifyTotpCode(secret, code, now)).toBe(true);
    expect(verifyTotpCode(secret, code, now + 30_000)).toBe(true);
    expect(verifyTotpCode(secret, '000000', now)).toBe(false);
  });

  it('normalizes Somalia phones/emails and masks PII for logs', () => {
    expect(normalizeEmail('  User@Dukaamo.SO ')).toBe('user@dukaamo.so');
    expect(normalizePhone('0615123456')).toBe('+252615123456');
    expect(normalizePhone('+252 61 512 3456')).toBe('+252615123456');
    expect(maskIdentifier('hodan@dukaamo.so')).toBe('h***@dukaamo.so');
    expect(maskIdentifier('+252615123456')).toBe('+252***56');
    expect(hashSecretToken('abc', 'pepper')).not.toBe('abc');
  });
});
