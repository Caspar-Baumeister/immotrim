import "server-only";
import { adminAuth } from "./admin";
import type { SessionUser } from "./session";

// The iPhone app signs in with Firebase Auth and sends its ID token as
// `Authorization: Bearer <token>`. Revoked tokens are rejected.
export async function getBearerUser(request: Request): Promise<SessionUser | null> {
  const header = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(header);
  if (!match) return null;
  try {
    const decoded = await adminAuth().verifyIdToken(match[1], true);
    return { uid: decoded.uid, email: decoded.email ?? null };
  } catch {
    return null;
  }
}
