import type {
  CategoryBudget,
  DebtRecord,
  SavingsGoal,
  TransactionItem,
  UserSettings,
  WalletAccount,
  WalletTransfer,
  WorkTask,
} from '../types';

export interface MizanBackupPayload {
  version: 1;
  exportedAt: string;
  currency: string;
  settings: Partial<
    Pick<
      UserSettings,
      'displayName' | 'currency' | 'monthlyIncomeTarget' | 'needsPct' | 'wantsPct' | 'savingsPct' | 'theme'
    >
  >;
  transactions: Array<Omit<TransactionItem, 'id' | 'ownerId'>>;
  budgets: Array<Omit<CategoryBudget, 'id' | 'ownerId'>>;
  wallets: Array<Omit<WalletAccount, 'id' | 'ownerId'>>;
  transfers: Array<Omit<WalletTransfer, 'id' | 'ownerId'>>;
  debts: Array<Omit<DebtRecord, 'id' | 'ownerId'>>;
  goals: Array<Omit<SavingsGoal, 'id' | 'ownerId'>>;
  tasks: Array<Omit<WorkTask, 'id' | 'ownerId'>>;
}

interface EncryptedBackupEnvelope {
  app: 'mizan';
  format: 'mizan-encrypted-backup-v1';
  exportedAt: string;
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  cipher: 'AES-GCM-256';
  salt: string;
  iv: string;
  ciphertext: string;
}

const PBKDF2_ITERATIONS = 150_000;

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return window.btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = window.atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

async function deriveAesKey(passphrase: string, salt: Uint8Array, iterations: number): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const keyMaterial = await window.crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  const saltBuf = new ArrayBuffer(salt.byteLength);
  new Uint8Array(saltBuf).set(salt);

  return window.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: saltBuf,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function createEncryptedBackupJson(
  payload: MizanBackupPayload,
  passphrase: string
): Promise<string> {
  if (passphrase.trim().length < 6) {
    throw new Error('PASSPHRASE_TOO_SHORT');
  }
  const salt = window.crypto.getRandomValues(new Uint8Array(16));
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(passphrase, salt, PBKDF2_ITERATIONS);

  const plaintext = new TextEncoder().encode(JSON.stringify(payload));
  const ivBuf = new ArrayBuffer(iv.byteLength);
  new Uint8Array(ivBuf).set(iv);

  const encrypted = await window.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: ivBuf },
    key,
    plaintext
  );

  const envelope: EncryptedBackupEnvelope = {
    app: 'mizan',
    format: 'mizan-encrypted-backup-v1',
    exportedAt: payload.exportedAt,
    kdf: 'PBKDF2-SHA256',
    iterations: PBKDF2_ITERATIONS,
    cipher: 'AES-GCM-256',
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(encrypted)),
  };

  return JSON.stringify(envelope, null, 2);
}

export function downloadTextFile(filename: string, content: string, mime = 'application/json'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function asSafeArray<T>(val: unknown, maxLen: number): T[] {
  return Array.isArray(val) ? (val.slice(0, maxLen) as T[]) : [];
}

export async function decryptBackupJson(
  fileContent: string,
  passphrase: string
): Promise<MizanBackupPayload> {
  let envelope: Partial<EncryptedBackupEnvelope>;
  try {
    envelope = JSON.parse(fileContent) as Partial<EncryptedBackupEnvelope>;
  } catch {
    throw new Error('INVALID_FILE');
  }

  if (
    envelope.app !== 'mizan' ||
    envelope.format !== 'mizan-encrypted-backup-v1' ||
    typeof envelope.salt !== 'string' ||
    typeof envelope.iv !== 'string' ||
    typeof envelope.ciphertext !== 'string'
  ) {
    throw new Error('INVALID_FILE');
  }

  const iterations =
    typeof envelope.iterations === 'number' &&
    Number.isFinite(envelope.iterations) &&
    envelope.iterations >= 50_000 &&
    envelope.iterations <= 500_000
      ? Math.floor(envelope.iterations)
      : PBKDF2_ITERATIONS;

  const salt = base64ToBytes(envelope.salt);
  const iv = base64ToBytes(envelope.iv);
  const ciphertext = base64ToBytes(envelope.ciphertext);
  const key = await deriveAesKey(passphrase, salt, iterations);

  const ivBuf = new ArrayBuffer(iv.byteLength);
  new Uint8Array(ivBuf).set(iv);
  const cipherBuf = new ArrayBuffer(ciphertext.byteLength);
  new Uint8Array(cipherBuf).set(ciphertext);

  let decrypted: ArrayBuffer;
  try {
    decrypted = await window.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: ivBuf },
      key,
      cipherBuf
    );
  } catch {
    throw new Error('WRONG_PASSPHRASE');
  }

  const rawText = new TextDecoder().decode(decrypted);
  let parsed: Partial<MizanBackupPayload>;
  try {
    parsed = JSON.parse(rawText) as Partial<MizanBackupPayload>;
  } catch {
    throw new Error('CORRUPT_PAYLOAD');
  }

  return {
    version: 1,
    exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString(),
    currency: typeof parsed.currency === 'string' ? parsed.currency : 'XOF',
    settings: typeof parsed.settings === 'object' && parsed.settings ? parsed.settings : {},
    transactions: asSafeArray(parsed.transactions, 500),
    budgets: asSafeArray(parsed.budgets, 80),
    wallets: asSafeArray(parsed.wallets, 50),
    transfers: asSafeArray(parsed.transfers, 200),
    debts: asSafeArray(parsed.debts, 120),
    goals: asSafeArray(parsed.goals, 80),
    tasks: asSafeArray(parsed.tasks, 200),
  };
}
