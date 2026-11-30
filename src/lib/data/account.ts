import "server-only";
import { adminAuth, adminBucket, adminDb } from "@/lib/firebase/admin";
import { getUserDoc, userRef } from "@/lib/data/users";
import { getStripe } from "@/lib/stripe";

// Deletes an account: cancels a running Stripe subscription, removes all
// documents in Storage, the user's Firestore data and the login.
export async function deleteAccountData(uid: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const sub = (await getUserDoc(uid))?.subscription;
  if (sub?.stripe_subscription_id && ["active", "trialing", "past_due"].includes(sub.status)) {
    try {
      await getStripe().subscriptions.cancel(sub.stripe_subscription_id);
    } catch (e) {
      // A subscription Stripe no longer knows is fine; anything else stops the
      // deletion so nobody keeps paying for a deleted account.
      const code = (e as { code?: string }).code;
      if (code !== "resource_missing") {
        console.error("[account-delete] stripe cancel failed", e);
        return { ok: false, error: "stripe_cancel_failed" };
      }
    }
  }

  await adminBucket().deleteFiles({ prefix: `users/${uid}/` }).catch((e) => {
    console.error("[account-delete] storage cleanup failed", e);
  });
  await adminDb().recursiveDelete(userRef(uid));
  await adminAuth().deleteUser(uid).catch(() => {});
  return { ok: true };
}
