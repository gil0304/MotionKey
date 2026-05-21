import { createPublicKey, verify as cryptoVerify } from "node:crypto";
import type { SignedPayload } from "@/types/challenge";

// iPhone side signs with Ed25519 (CryptoKit Curve25519.Signing).
// The public key is stored as base64-encoded raw 32 bytes.

const rawEd25519ToPublicKey = (rawBase64: string) => {
  const raw = Buffer.from(rawBase64, "base64");
  if (raw.length !== 32) {
    throw new Error("Ed25519 public key must be 32 bytes");
  }
  // SubjectPublicKeyInfo DER prefix for Ed25519 (RFC 8410).
  const prefix = Buffer.from("302a300506032b6570032100", "hex");
  const der = Buffer.concat([prefix, raw]);
  return createPublicKey({ key: der, format: "der", type: "spki" });
};

export const canonicalize = (payload: SignedPayload): Buffer => {
  // Stable, key-sorted JSON so iPhone and server agree byte-for-byte.
  // Keys MUST stay in this alphabetical order — matches Swift's
  // JSONEncoder(.sortedKeys) output on the iPhone side.
  const ordered = {
    accountId: payload.accountId,
    challengeId: payload.challengeId,
    motionPattern: payload.motionPattern,
    nonce: payload.nonce,
    timestamp: payload.timestamp,
    userId: payload.userId,
  };
  return Buffer.from(JSON.stringify(ordered), "utf8");
};

export const verifySignature = (
  payload: SignedPayload,
  signatureBase64: string,
  publicKeyBase64: string,
): boolean => {
  const pubKey = rawEd25519ToPublicKey(publicKeyBase64);
  const data = canonicalize(payload);
  const sig = Buffer.from(signatureBase64, "base64");
  return cryptoVerify(null, data, pubKey, sig);
};
