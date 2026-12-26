/**
 * What a buyer reads about each product on Stripe's Checkout page, receipts and
 * portal. One copy: provision-catalog.mjs writes it and check-catalog-parity.mjs
 * compares Stripe against it.
 *
 * Checkout is customer-facing copy outside the site, so CLAUDE.md rule 13 holds
 * here too: a description may promise only what credits can buy. That is AI tutor
 * questions. Hardware runs are not available, so nothing here may mention them;
 * `UNAVAILABLE_CLAIMS` in parity-rules.mjs fails the build if one does.
 *
 * Credit counts come from CATALOG, which is what the webhook grants.
 */
import { CATALOG, CUSTOM_TOPUP_PRODUCT } from "../../../lambda/stripe/catalog.mjs";

const credits = (lookupKey) => CATALOG[lookupKey].credits.toLocaleString("en-US");

/** Keyed by the literal Stripe product id. `ql_credits` must be exactly that:
 *  a custom top-up names it in price_data.product. */
export const PRODUCTS = {
  [CUSTOM_TOPUP_PRODUCT]: {
    name: "Quantum Learner Credits",
    description: "Credits pay for AI tutor questions. 1 credit = $0.01. Purchased credits never expire.",
  },
  ql_plus: {
    name: "Quantum Learner Plus",
    description: `${credits("ql_plus_monthly")} credits every month. Credits pay for AI tutor questions.`,
  },
  ql_pro: {
    name: "Quantum Learner Pro",
    description: `${credits("ql_pro_monthly")} credits every month. Credits pay for AI tutor questions.`,
  },
};

const PRODUCT_BY_TIER = { plus: "ql_plus", pro: "ql_pro" };

/** The product a CATALOG entry is sold under. */
export function productFor(spec) {
  if (spec.mode !== "subscription") return CUSTOM_TOPUP_PRODUCT;
  const product = PRODUCT_BY_TIER[spec.tier];
  if (!product) throw new Error(`no Stripe product is defined for the tier "${spec.tier}"`);
  return product;
}
