import { createPublicKey, verify as nodeVerify } from "node:crypto";
import { canonicalize } from "./canonicalize";
import type { SignedPayload } from "./types";

// iPhone signs with Ed25519 (CryptoKit Curve25519.Signing).
// We accept the public key as base64-encoded raw 32 bytes.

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

export const verifySignature = (
  payload: SignedPayload,
  signatureBase64: string,
  publicKeyBase64: string,
): boolean => {
  const pubKey = rawEd25519ToPublicKey(publicKeyBase64);
  const data = Buffer.from(canonicalize(payload));
  const sig = Buffer.from(signatureBase64, "base64");
  return nodeVerify(null, data, pubKey, sig);
};
