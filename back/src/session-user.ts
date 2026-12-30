import type { AuthUser } from "./auth.js";
import { env } from "./env.js";
import { hasAcceptedTerms } from "./terms.js";

// Only used for the authenticated account's own session, never for group profiles.
export function sessionUser(user: AuthUser, config: Pick<typeof env, "welcomePhone" | "welcomeMessage"> = env) {
  const { welcomePhone, welcomeMessage } = config;
  const eligible = welcomePhone && /^09\d{9}$/.test(welcomePhone) && user.phone === welcomePhone;
  return {
    id: user.id,
    phone: user.phone,
    nickname: user.nickname,
    hasAvatar: Boolean(user.avatar_path),
    termsAccepted: hasAcceptedTerms(user),
    ...(eligible && welcomeMessage ? { welcomeMessage } : {}),
  };
}
