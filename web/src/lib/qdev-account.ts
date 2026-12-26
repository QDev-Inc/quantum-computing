// The parts of a QDEV account that live on quantumdev.io. Learn signs members
// in through QDEV's own sign-in page and keeps no password, so making an
// account and closing one both happen there. These addresses are the stable
// ones QDEV documents for people and for agents.

/** Where an account is made. `from=learn` tells QDEV which product sent them. */
export const QDEV_SIGN_UP_URL = "https://quantumdev.io/account/?from=learn#sign-up";

/** The section of the account page that closes the account for good. */
export const QDEV_CLOSE_ACCOUNT_URL = "https://quantumdev.io/account/#settings-close";
