import { createTestDatabase } from "@repo/db/testing";
import { afterAll, describe, expect, it } from "vitest";

import type { TRPCContext } from "../lib/context";
import { createCallerFactory } from "../lib/trpc";
import { statusRouter } from "./status";

const createCaller = createCallerFactory(statusRouter);

const { db, close } = await createTestDatabase();

afterAll(close);

function testCtx(env: Partial<TRPCContext["env"]> = {}): TRPCContext {
  return {
    req: new Request("http://localhost"),
    info: {} as TRPCContext["info"],
    session: null,
    user: null,
    db,
    dbCached: db,
    env: {
      ENVIRONMENT: "development",
      APP_NAME: "Example",
      APP_ORIGIN: "http://localhost:5173",
      BETTER_AUTH_SECRET: "x".repeat(32),
      RESEND_API_KEY: "re_test",
      RESEND_EMAIL_FROM: "noreply@example.com",
      ...env,
    },
  };
}

describe("status.envSafe", () => {
  it("returns non-secret deployment fields", async () => {
    const caller = createCaller(
      testCtx({
        APP_NAME: "Acme",
        ENVIRONMENT: "staging",
        STRIPE_SECRET_KEY: "sk_test",
        STRIPE_WEBHOOK_SECRET: "whsec_test",
        STRIPE_STARTER_PRICE_ID: "price_starter",
        STRIPE_PRO_PRICE_ID: "price_pro",
      }),
    );

    await expect(caller.envSafe()).resolves.toEqual({
      ok: true,
      appName: "Acme",
      environment: "staging",
      billingEnabled: true,
    });
  });

  it("reports billingEnabled false when Stripe is incomplete", async () => {
    const caller = createCaller(testCtx());

    await expect(caller.envSafe()).resolves.toMatchObject({
      ok: true,
      billingEnabled: false,
    });
  });
});
