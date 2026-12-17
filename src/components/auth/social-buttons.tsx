"use client";

// Social login buttons - currently disabled
// To enable, configure OAuth providers in convex/auth.config.ts
// and set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, etc.
export function SocialButtons() {
  // OAuth providers not configured - don't render social buttons
  return null;
}

export function Divider() {
  // No divider needed when social buttons are disabled
  return null;
}
