/**
 * Token encryption utilities
 * Uses AES-256 (via crypto-js) to encrypt/decrypt Discord tokens before
 * storing them in the database.
 *
 * The encryption key is read from ENV.encryptionKey (ENCRYPTION_KEY env var).
 * It must be exactly 32 characters for AES-256.
 */

import CryptoJS from "crypto-js";
import { ENV } from "../_core/env";

function getKey(): string {
  const key = ENV.encryptionKey;
  if (key.length !== 32) {
    console.warn(
      `[encryption] ENCRYPTION_KEY should be exactly 32 characters (got ${key.length}). ` +
        "Tokens will be stored with a padded/truncated key — update your .env."
    );
    return key.padEnd(32, "!").slice(0, 32);
  }
  return key;
}

/**
 * Encrypt a plaintext Discord token.
 * Returns a Base64-encoded AES ciphertext string safe for DB storage.
 */
export function encryptToken(plaintext: string): string {
  return CryptoJS.AES.encrypt(plaintext, getKey()).toString();
}

/**
 * Decrypt a previously encrypted token.
 * Throws if the ciphertext is invalid or the key has changed.
 */
export function decryptToken(ciphertext: string): string {
  const bytes = CryptoJS.AES.decrypt(ciphertext, getKey());
  const plaintext = bytes.toString(CryptoJS.enc.Utf8);
  if (!plaintext) {
    throw new Error(
      "Failed to decrypt token — ciphertext may be corrupt or the key changed."
    );
  }
  return plaintext;
}
