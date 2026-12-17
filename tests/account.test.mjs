import { test } from "node:test";
import assert from "node:assert/strict";
import { accountError } from "../src/components/auth/account-error";

test("signup and login distinguish an unavailable backend from bad credentials", () => {
  for (const reason of [
    "[CONVEX A(auth:signIn)] Server Error You have exceeded the free plan limits, so your deployments have been disabled.",
    "Failed to fetch",
    "NetworkError when attempting to fetch resource.",
  ]) {
    assert.match(accountError(new Error(reason), "Check your credentials."), /account service/i);
  }
});

test("account errors use the form's fallback without exposing backend messages", () => {
  const fallback = "We couldn’t create your account.";
  assert.equal(accountError(new Error("Internal provider error"), fallback), fallback);
  assert.equal(accountError(null, fallback), fallback);
});
