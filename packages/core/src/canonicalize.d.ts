import type { SignedPayload } from "./types";
/**
 * Render the payload as alphabetical-key JSON. Both the iPhone (via
 * Swift's JSONEncoder(.sortedKeys)) and the server (this function) must
 * produce identical bytes — otherwise the signature won't verify.
 */
export declare const canonicalize: (payload: SignedPayload) => Uint8Array;
//# sourceMappingURL=canonicalize.d.ts.map