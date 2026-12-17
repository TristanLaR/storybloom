export function accountError(error: unknown, fallback: string) {
  const message = error instanceof Error ? error.message : "";
  if (
    /deployments? (?:has|have) been disabled|exceeded the free plan limits|failed to fetch|networkerror/i.test(
      message,
    )
  ) {
    return "We can’t reach the account service right now. Please try again later.";
  }
  return fallback;
}
