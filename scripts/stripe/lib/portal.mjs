/**
 * Learn's billing portal: what a subscriber may do on Stripe's own page.
 *
 * It has a configuration of its own, found again by its metadata tag, so Learn
 * never depends on the account's default portal settings and never changes them.
 * Another QDEV product may share this Stripe account.
 *
 * Plan and quantity changes are OFF. Changing plan mid-period raises questions
 * about how many credits to grant that nobody has settled, so a member changes
 * plan by cancelling and subscribing again.
 */
export const PORTAL_TAG = { key: "ql_portal", value: "learn" };

export const PORTAL = {
  name: "Quantum Learner billing",
  privacyPolicyUrl: "https://learn.quantumdev.io/privacy",
};

/** The form body for creating or updating the configuration. */
export function portalForm() {
  return new URLSearchParams({
    name: PORTAL.name,
    [`metadata[${PORTAL_TAG.key}]`]: PORTAL_TAG.value,
    "business_profile[privacy_policy_url]": PORTAL.privacyPolicyUrl,
    "features[subscription_cancel][enabled]": "true",
    "features[subscription_cancel][mode]": "at_period_end",
    "features[subscription_cancel][proration_behavior]": "none",
    "features[payment_method_update][enabled]": "true",
    "features[invoice_history][enabled]": "true",
    "features[customer_update][enabled]": "true",
    "features[customer_update][allowed_updates][]": "email",
    "features[subscription_update][enabled]": "false",
  });
}

/**
 * Learn's active configuration among all of them, or null. Two tagged ones would
 * mean the function might be handed either, so that is an error to resolve by
 * hand rather than a choice to make here.
 */
export function findPortal(configurations) {
  const tagged = configurations.filter((c) => c.active && c.metadata?.[PORTAL_TAG.key] === PORTAL_TAG.value);
  if (tagged.length > 1) {
    throw new Error(
      `${tagged.length} active portal configurations carry the ${PORTAL_TAG.key} tag ` +
        `(${tagged.map((c) => c.id).join(", ")}). Deactivate all but the one the billing stack uses.`
    );
  }
  return tagged[0] ?? null;
}

/** Every way a configuration differs from what portalForm() asks for. */
export function portalIssues(config) {
  const f = config.features ?? {};
  const issues = [];
  const expect = (ok, text) => {
    if (!ok) issues.push(text);
  };
  expect(f.subscription_cancel?.enabled === true, "members cannot cancel their plan");
  expect(f.subscription_cancel?.mode === "at_period_end", "cancelling does not wait for the end of the paid period");
  expect(f.payment_method_update?.enabled === true, "members cannot change their card");
  expect(f.invoice_history?.enabled === true, "members cannot see their invoices");
  expect(
    f.customer_update?.enabled === true && String(f.customer_update.allowed_updates) === "email",
    "the billing email, and only the email, should be editable"
  );
  expect(f.subscription_update?.enabled === false, "plan or quantity changes are switched ON; they must be off");
  expect(config.business_profile?.privacy_policy_url === PORTAL.privacyPolicyUrl, "the privacy policy link is missing or wrong");
  expect(config.name === PORTAL.name, `the name is not "${PORTAL.name}"`);
  return issues;
}
