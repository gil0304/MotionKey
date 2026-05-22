/**
 * Render the payload as alphabetical-key JSON. Both the iPhone (via
 * Swift's JSONEncoder(.sortedKeys)) and the server (this function) must
 * produce identical bytes — otherwise the signature won't verify.
 */
export const canonicalize = (payload) => {
    const ordered = {
        accountId: payload.accountId,
        challengeId: payload.challengeId,
        motionPattern: payload.motionPattern,
        nonce: payload.nonce,
        timestamp: payload.timestamp,
        userId: payload.userId,
    };
    return new TextEncoder().encode(JSON.stringify(ordered));
};
