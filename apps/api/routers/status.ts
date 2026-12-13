import { publicProcedure, router } from "../lib/trpc.js";

/**
 * Env-safe deployment stub for SPA health / config probes.
 * Never returns secrets — only non-sensitive flags the client may need.
 */
export const statusRouter = router({
  envSafe: publicProcedure.query(({ ctx }) => {
    const billingEnabled = Boolean(
      ctx.env.STRIPE_SECRET_KEY &&
      ctx.env.STRIPE_WEBHOOK_SECRET &&
      ctx.env.STRIPE_STARTER_PRICE_ID &&
      ctx.env.STRIPE_PRO_PRICE_ID,
    );

    return {
      ok: true as const,
      appName: ctx.env.APP_NAME,
      environment: ctx.env.ENVIRONMENT,
      billingEnabled,
    };
  }),
});
