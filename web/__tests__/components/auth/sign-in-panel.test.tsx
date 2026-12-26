/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";

const signIn = jest.fn();
jest.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ signIn }) }));
jest.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

import { SignInPanel } from "@/components/auth/sign-in-panel";
import { SIGN_IN_ERRORS } from "@/lib/login-path";
import { agentT } from "@/lib/agent/agent-dict";

const at = (search: string) => window.history.replaceState({}, "", `/login${search}`);
const button = () => document.getElementById("sign-in-with-qdev")!;

describe("SignInPanel", () => {
  beforeEach(() => {
    signIn.mockReset().mockResolvedValue(undefined);
    at("");
  });

  it("asks for nothing here: one button to QDEV, and a link to create an account there", () => {
    const { container } = render(<SignInPanel />);
    expect(container.querySelectorAll("input, form")).toHaveLength(0);
    expect(screen.getAllByRole("button")).toHaveLength(1);
    expect(button()).toHaveTextContent("Sign in with your QDEV account");
    const create = document.getElementById("create-qdev-account")!;
    expect(create).toHaveAttribute("href", "https://quantumdev.io/account/?from=learn#sign-up");
    expect(container).toHaveTextContent(/need no account/);
  });

  it("takes the chosen plan along", async () => {
    at("?next=%2Fpricing%3Fplan%3Dplus");
    render(<SignInPanel />);
    await act(async () => void fireEvent.click(button()));
    expect(signIn).toHaveBeenCalledWith("/pricing?plan=plus");
  });

  it("starts one trip however often it is pressed, and says it is on its way", async () => {
    signIn.mockReturnValue(new Promise(() => {}));
    render(<SignInPanel />);
    await act(async () => void fireEvent.click(button()));
    await act(async () => void fireEvent.click(button()));
    expect(signIn).toHaveBeenCalledTimes(1);
    expect(button()).toHaveAttribute("aria-busy", "true");
    expect(button()).toHaveTextContent(/opening qdev/i);
  });

  it("a trip that cannot start says so and can be tried again", async () => {
    signIn.mockRejectedValueOnce(new Error("offline"));
    render(<SignInPanel />);
    await act(async () => void fireEvent.click(button()));
    expect(screen.getByRole("alert")).toHaveTextContent(/could not be opened/i);
    await act(async () => void fireEvent.click(button()));
    expect(signIn).toHaveBeenCalledTimes(2);
  });

  it.each(SIGN_IN_ERRORS)("says why the last try ended: %s", (error) => {
    at(`?error=${error}`);
    render(<SignInPanel />);
    expect(screen.getByRole("alert")).toHaveTextContent(agentT("en", `auth.errors.${error}`));
    expect(agentT("es", `auth.errors.${error}`)).not.toBe(agentT("en", `auth.errors.${error}`));
    expect(button()).toBeEnabled();
  });

  it("ignores a reason it does not know", () => {
    at("?error=%3Cscript%3E");
    render(<SignInPanel />);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("is in the exported HTML, button and link", () => {
    const html = renderToString(<SignInPanel />);
    expect(html).toContain('id="sign-in-with-qdev"');
    expect(html).toContain('id="create-qdev-account"');
  });
});
