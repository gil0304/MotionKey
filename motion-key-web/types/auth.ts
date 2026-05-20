export type LoginStartRequest = {
  email: string;
  password: string;
};

export type LoginStartResponse = {
  challengeId: string;
  status: "pending";
  expiresAt: string;
};

// Traditional email+password login used by the iPhone app to bootstrap a
// session token before it can register itself as a trusted device.
export type LoginRequest = {
  email: string;
  password: string;
};

export type LoginResponse = {
  userId: string;
  email: string;
  token: string; // JWT
  expiresAt: string; // ISO
};

export type SignupRequest = {
  email: string;
  password: string;
};

// Same shape as LoginResponse so callers can treat signup as auto-login.
export type SignupResponse = LoginResponse;

export type LoginStatusResponse = {
  status: "pending" | "opened" | "approved" | "rejected" | "expired";
};

export type SessionPayload = {
  userId: string;
  email: string;
  issuedAt: number;
  expiresAt: number;
};
