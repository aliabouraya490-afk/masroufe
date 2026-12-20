export interface PrivacyLockConfig {
  enabled: boolean;
  pinHash: string;
  pinSalt: string;
  pinLength: 4 | 6;
  biometricEnabled: boolean;
  credentialId?: string;
  autoLockMinutes: 0 | 1 | 5 | 15;
  lockOnHide: boolean;
  failedAttempts: number;
  lockUntil: number;
}

const DEFAULT_CONFIG: PrivacyLockConfig = {
  enabled: false,
  pinHash: '',
  pinSalt: '',
  pinLength: 4,
  biometricEnabled: false,
  autoLockMinutes: 5,
  lockOnHide: true,
  failedAttempts: 0,
  lockUntil: 0,
};

const PBKDF2_ITERATIONS = 120_000;
export const MAX_FAILED_ATTEMPTS = 5;
export const COOLDOWN_MS = 30_000;

function getStorageKey(uid: string): string {
  return `mizan_privacy_lock_${uid}`;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.length % 2 === 0 ? hex : '';
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(b64url: string): Uint8Array {
  const padded = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = window.atob(padded + '='.repeat(padLen));
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function loadLockConfig(uid: string): PrivacyLockConfig {
  try {
    const raw = window.localStorage.getItem(getStorageKey(uid));
    if (!raw) return { ...DEFAULT_CONFIG };
    const parsed = JSON.parse(raw) as Partial<PrivacyLockConfig>;
    return {
      enabled: Boolean(parsed.enabled && parsed.pinHash && parsed.pinSalt),
      pinHash: typeof parsed.pinHash === 'string' ? parsed.pinHash : '',
      pinSalt: typeof parsed.pinSalt === 'string' ? parsed.pinSalt : '',
      pinLength: parsed.pinLength === 6 ? 6 : 4,
      biometricEnabled: Boolean(parsed.biometricEnabled && parsed.credentialId),
      credentialId: typeof parsed.credentialId === 'string' ? parsed.credentialId : undefined,
      autoLockMinutes:
        parsed.autoLockMinutes === 0 ||
        parsed.autoLockMinutes === 1 ||
        parsed.autoLockMinutes === 5 ||
        parsed.autoLockMinutes === 15
          ? parsed.autoLockMinutes
          : 5,
      lockOnHide: parsed.lockOnHide !== false,
      failedAttempts:
        typeof parsed.failedAttempts === 'number' && Number.isFinite(parsed.failedAttempts)
          ? Math.max(0, Math.floor(parsed.failedAttempts))
          : 0,
      lockUntil:
        typeof parsed.lockUntil === 'number' && Number.isFinite(parsed.lockUntil)
          ? parsed.lockUntil
          : 0,
    };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

export function saveLockConfig(uid: string, config: PrivacyLockConfig): void {
  try {
    window.localStorage.setItem(getStorageKey(uid), JSON.stringify(config));
  } catch {
    // ignore storage errors
  }
}

export function clearLockConfig(uid: string): void {
  try {
    window.localStorage.removeItem(getStorageKey(uid));
  } catch {
    // ignore storage errors
  }
}

export async function hashPin(
  pin: string,
  existingSaltHex?: string
): Promise<{ hashHex: string; saltHex: string }> {
  const salt = existingSaltHex
    ? hexToBytes(existingSaltHex)
    : window.crypto.getRandomValues(new Uint8Array(16));
  const saltBuffer = new ArrayBuffer(salt.byteLength);
  new Uint8Array(saltBuffer).set(salt);

  const enc = new TextEncoder();
  const keyMaterial = await window.crypto.subtle.importKey(
    'raw',
    enc.encode(pin),
    'PBKDF2',
    false,
    ['deriveBits']
  );

  const derived = await window.crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBuffer,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );

  return {
    hashHex: bytesToHex(new Uint8Array(derived)),
    saltHex: bytesToHex(salt),
  };
}

export async function verifyPin(pin: string, config: PrivacyLockConfig): Promise<boolean> {
  if (!config.pinHash || !config.pinSalt) return false;
  const { hashHex } = await hashPin(pin, config.pinSalt);
  return timingSafeEqualHex(hashHex, config.pinHash);
}

export async function isBiometricSupported(): Promise<boolean> {
  try {
    if (
      typeof window === 'undefined' ||
      !window.isSecureContext ||
      !window.PublicKeyCredential ||
      typeof window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable !== 'function'
    ) {
      return false;
    }
    return await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

export async function registerBiometric(uid: string, displayName: string): Promise<string> {
  if (!navigator.credentials || !navigator.credentials.create) {
    throw new Error('BIOMETRIC_UNAVAILABLE');
  }
  const challenge = window.crypto.getRandomValues(new Uint8Array(32));
  const userIdBytes = new TextEncoder().encode(uid.slice(0, 64));

  const credential = (await navigator.credentials.create({
    publicKey: {
      challenge,
      rp: {
        name: 'ميزان (Mizan)',
      },
      user: {
        id: userIdBytes,
        name: displayName || uid.slice(0, 12),
        displayName: displayName || 'Mizan User',
      },
      pubKeyCredParams: [
        { alg: -7, type: 'public-key' },
        { alg: -257, type: 'public-key' },
      ],
      authenticatorSelection: {
        authenticatorAttachment: 'platform',
        userVerification: 'required',
        residentKey: 'preferred',
      },
      timeout: 60_000,
      attestation: 'none',
    },
  })) as PublicKeyCredential | null;

  if (!credential) {
    throw new Error('BIOMETRIC_CANCELLED');
  }
  return bytesToBase64Url(new Uint8Array(credential.rawId));
}

export async function authenticateBiometric(credentialId: string): Promise<boolean> {
  if (!navigator.credentials || !navigator.credentials.get) {
    throw new Error('BIOMETRIC_UNAVAILABLE');
  }
  const challenge = window.crypto.getRandomValues(new Uint8Array(32));
  const idBytes = base64UrlToBytes(credentialId);
  const idBuffer = new ArrayBuffer(idBytes.byteLength);
  new Uint8Array(idBuffer).set(idBytes);

  const assertion = await navigator.credentials.get({
    publicKey: {
      challenge,
      allowCredentials: [
        {
          id: idBuffer,
          type: 'public-key',
          transports: ['internal'],
        },
      ],
      userVerification: 'required',
      timeout: 60_000,
    },
  });

  return Boolean(assertion);
}
