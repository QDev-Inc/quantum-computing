// The ids of the controls an account is used through. They are a contract:
// llms.txt and /agents name them, so an assistant can find each control
// whatever language the page is in. Kept apart from the components because a
// server page that imports from a client component gets no value.

export const SIGN_IN_BUTTON_ID = "sign-in-with-qdev";
export const CREATE_ACCOUNT_LINK_ID = "create-qdev-account";
/** In the header, once signed in: opens with the menu. */
export const SIGN_OUT_BUTTON_ID = "account-sign-out";
/** In the header, signed out. */
export const SIGN_IN_LINK_ID = "account-sign-in";
/** Offered above the page after signing in, when this browser holds earlier progress. */
export const ADD_EARLIER_PROGRESS_ID = "add-earlier-progress";
export const REMOVE_EARLIER_PROGRESS_ID = "remove-earlier-progress";
export const DELETE_DATA_BUTTON_ID = "delete-learn-data";
/** In the same panel: also delete what was done here while signed out. */
export const DELETE_SIGNED_OUT_BOX_ID = "delete-signed-out-progress";
export const CLOSE_ACCOUNT_LINK_ID = "close-qdev-account";
/** The plan, the balance and Manage billing, on /workspace. */
export const BILLING_SECTION_ID = "billing";
