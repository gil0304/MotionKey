// Authenticator model: the Web service is the Relying Party (RP). User logs
// in with email+password. If they have at least one MotionKeyAccount enrolled,
// the response asks for 2FA via the iPhone app; otherwise we log them in
// immediately by setting an HTTP-only session cookie.

export type LoginRequest = {
  email: string;
  password: string;
};

export type LoginResponse =
  | {
      mode: "logged_in";
      userId: string;
      email: string;
      expiresAt: string; // ISO
    }
  | {
      mode: "2fa_required";
      challengeId: string;
      expiresAt: string; // ISO
    };

export type SignupRequest = {
  email: string;
  password: string;
};

/**
 * On signup the user has no 2FA yet — we always log them in and the UI sends
 * them straight to /settings/2fa to enroll their iPhone.
 */
export type SignupResponse = {
  userId: string;
  email: string;
  expiresAt: string;
};

/**
 * Called by the PC waiting page after WS notifies it that the challenge was
 * approved. Server validates, sets the session cookie, returns the user.
 */
export type LoginCompleteRequest = {
  challengeId: string;
};

export type LoginCompleteResponse = {
  userId: string;
  email: string;
  expiresAt: string;
};

export type LoginStatusResponse = {
  status: "pending" | "opened" | "approved" | "rejected" | "expired";
};

export type SessionPayload = {
  userId: string;
  email: string;
  issuedAt: number;
  expiresAt: number;
};
