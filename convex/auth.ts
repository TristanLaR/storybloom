import { convexAuth } from "@convex-dev/auth/server";
import { Password } from "@convex-dev/auth/providers/Password";
import { getOptionalAuthenticatedUser } from "./lib/authHelpers";
import { query } from "./_generated/server";

// Configure and export auth functions
export const { auth, signIn, signOut, store } = convexAuth({
  providers: [
    Password({
      profile({ email, name }) {
        if (typeof email !== "string" || !email.trim()) throw new Error("Email required");
        return {
          email: email.trim(),
          ...(typeof name === "string" && name.trim() ? { name: name.trim() } : {}),
        };
      },
    }),
  ],
});

// Export the auth helper functions
export const { getUserId, getSessionId } = auth;

export const currentUser = query({
  args: {},
  handler: async (ctx) => {
    return getOptionalAuthenticatedUser(ctx);
  },
});

export const isAuthenticated = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    return identity !== null;
  },
});
