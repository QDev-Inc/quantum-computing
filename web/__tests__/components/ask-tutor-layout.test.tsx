/**
 * @jest-environment jsdom
 *
 * The tutor through the site's real root layout. The panel once worked in its own
 * test, with a wallet and a token passed as props, while the layout mounted it
 * with neither, so no page of the site could ever have asked a paid question.
 */
import "@testing-library/jest-dom";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { webcrypto } from "node:crypto";
import { ReadableStream } from "node:stream/web";
import { TextDecoder, TextEncoder } from "node:util";
import type { AuthStatus } from "@/components/auth/auth-provider";

const g = globalThis as Record<string, unknown>;
g.ReadableStream ??= ReadableStream;
g.TextEncoder ??= TextEncoder;
g.TextDecoder ??= TextDecoder;
if (!globalThis.crypto?.subtle) Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true });

jest.mock("next/navigation", () => ({
  usePathname: () => "/learn/03-algorithms",
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), prefetch: jest.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
// The one part of sign-in that talks to Cognito. Everything between it and the
// panel is the real provider.
let mockStatus: AuthStatus = "authenticated";
jest.mock("@/components/auth/amplify-auth-bridge", () => ({
  __esModule: true,
  default: function Bridge({ onStatus }: { onStatus: (s: AuthStatus) => void }) {
    const { useEffect } = require("react") as typeof import("react");
    useEffect(() => onStatus(mockStatus), [onStatus]);
    return null;
  },
}));
jest.mock("aws-amplify/auth", () => ({
  fetchAuthSession: async () => ({ tokens: { idToken: { toString: () => "id-token" } } }),
}));

import RootLayout from "@/app/layout";

const ENV = {
  NEXT_PUBLIC_TUTOR_URL: "https://tutor.example/",
  NEXT_PUBLIC_TUTOR_METERED: "1",
  NEXT_PUBLIC_COGNITO_USER_POOL_ID: "us-east-2_TestPool",
  NEXT_PUBLIC_COGNITO_CLIENT_ID: "testclientid",
  NEXT_PUBLIC_COGNITO_DOMAIN: "auth.example.com",
  NEXT_PUBLIC_AWS_REGION: "us-east-2",
};

function answer(text: string) {
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      c.enqueue(new TextEncoder().encode(text));
      c.close();
    },
  });
  return { ok: true, status: 200, body } as unknown as Response;
}

const sent: { body: Record<string, unknown>; headers: Record<string, string> }[] = [];
beforeEach(() => {
  sent.length = 0;
  mockStatus = "authenticated";
  window.matchMedia = jest.fn().mockReturnValue({ matches: true, addEventListener: jest.fn(), removeEventListener: jest.fn(), addListener: jest.fn(), removeListener: jest.fn() }) as never;
  global.fetch = jest.fn(async (_url: string, init: RequestInit) => {
    const body = JSON.parse(init.body as string);
    sent.push({ body, headers: init.headers as Record<string, string> });
    return body.status
      ? answer(JSON.stringify({ access: "plan", tier: "plus", credits: 50, creditsOwed: 0, models: [{ id: "haiku-4-5", label: "Claude Haiku 4.5" }], defaultModel: "haiku-4-5" }))
      : answer('An answer.<<TUTOR-META>>{"model":"haiku-4-5","label":"Claude Haiku 4.5","cutShort":false,"credits":1,"balance":49}');
  }) as unknown as typeof fetch;
});
afterEach(() => {
  for (const k of Object.keys(ENV)) delete process.env[k];
});

async function renderSite() {
  await act(async () => {
    render(<RootLayout><p>lesson</p></RootLayout>, { container: document });
  });
}

it("asks and pays for a question with the signed-in member's token", async () => {
  Object.assign(process.env, ENV);
  await renderSite();
  fireEvent.click(await screen.findByLabelText("Ask about this lesson"));
  const input = await screen.findByLabelText("Your question");
  expect(document.getElementById("ask-tutor-balance")).toHaveTextContent("Balance: 50 credits");
  fireEvent.change(input, { target: { value: "why?" } });
  fireEvent.keyDown(input, { key: "Enter" });
  expect(await screen.findByText("An answer.")).toBeInTheDocument();
  await waitFor(() => expect(document.getElementById("ask-tutor-balance")).toHaveTextContent("Balance: 49 credits"));
  expect(sent).toHaveLength(2);
  for (const { headers } of sent) expect(headers["x-tutor-auth"]).toBe("id-token");
});

it("asks a signed-out reader to sign in, and sends nothing", async () => {
  Object.assign(process.env, ENV);
  mockStatus = "unauthenticated";
  await renderSite();
  fireEvent.click(await screen.findByLabelText("Ask about this lesson"));
  expect(await screen.findByRole("link", { name: "Sign in or create an account" })).toHaveAttribute(
    "href",
    "/login?next=%2Flearn%2F03-algorithms",
  );
  expect(sent).toHaveLength(0);
});

it("adds nothing to the page with no settings", async () => {
  await renderSite();
  expect(screen.getByText("lesson")).toBeInTheDocument();
  expect(document.getElementById("ask-tutor-trigger")).toBeNull();
});
