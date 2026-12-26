/**
 * Loads another address, ending this page. In its own module so a test can
 * replace it: jsdom does not allow window.location to be spied on.
 */
export function leaveSite(url: string): void {
  window.location.assign(url);
}

/**
 * The same for a page Back must not return to. A full load, unlike the router,
 * also ends whatever request this page still has running.
 */
export function replacePage(path: string): void {
  window.location.replace(path);
}
