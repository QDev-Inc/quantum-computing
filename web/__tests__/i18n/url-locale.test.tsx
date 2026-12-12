/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { act, render, screen } from "@testing-library/react";
import { LOCALE_STORAGE_KEY, LocaleProvider, useLocale } from "@/i18n";
import { LocaleRouteSync } from "@/components/locale-route-sync";

let mockPathname: string | null;
const push = jest.fn();
const replace = jest.fn();

jest.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
  useRouter: () => ({ push, replace }),
}));

function Probe() {
  const { locale, setLocale, t } = useLocale();
  return (
    <div>
      <p data-testid="locale">{locale}</p>
      <p data-testid="label">{t("nav.pricing")}</p>
      <button onClick={() => setLocale("es")}>es</button>
      <button onClick={() => setLocale("en")}>en</button>
    </div>
  );
}

function renderAt(pathname: string, search = "", hash = "") {
  mockPathname = pathname;
  window.history.replaceState(null, "", `${pathname}${search}${hash}`);
  return render(
    <LocaleProvider>
      <LocaleRouteSync />
      <Probe />
    </LocaleProvider>,
  );
}

beforeEach(() => {
  push.mockReset();
  replace.mockReset();
  localStorage.clear();
});

afterAll(() => {
  window.history.replaceState(null, "", "/");
});

describe("the language a page renders in", () => {
  it("is Spanish under /es even when English is saved", () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, "en");
    renderAt("/es/glossary");
    expect(screen.getByTestId("locale")).toHaveTextContent("es");
    expect(screen.getByTestId("label")).toHaveTextContent("Precios");
    expect(document.documentElement.lang).toBe("es");
  });

  it("follows the saved language on a page with one URL", () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, "es");
    renderAt("/learn/01-foundations");
    expect(screen.getByTestId("locale")).toHaveTextContent("es");
    expect(replace).not.toHaveBeenCalled();
  });

  it("is English on an English URL with nothing saved", () => {
    renderAt("/glossary");
    expect(screen.getByTestId("locale")).toHaveTextContent("en");
    expect(replace).not.toHaveBeenCalled();
  });
});

describe("arriving on a page", () => {
  it("saves Spanish for a first-time visitor who lands under /es", () => {
    renderAt("/es/glossary/qubit");
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe("es");
    expect(replace).not.toHaveBeenCalled();
  });

  it("does not overwrite a saved English choice when a Spanish link is opened", () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, "en");
    renderAt("/es/glossary/qubit");
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe("en");
    expect(replace).not.toHaveBeenCalled();
  });

  it("moves a Spanish learner from an English URL to its twin, keeping query and fragment", () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, "es");
    renderAt("/changelog", "?ref=mail", "#2026-12-12-x");
    expect(replace).toHaveBeenCalledWith("/es/changelog?ref=mail#2026-12-12-x");
  });

  it("moves the home page too", () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, "es");
    renderAt("/");
    expect(replace).toHaveBeenCalledWith("/es");
  });
});

describe("choosing a language in the selector", () => {
  it("goes from an English page to its Spanish twin and saves the choice", () => {
    renderAt("/glossary/qubit");
    act(() => screen.getByRole("button", { name: "es" }).click());
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe("es");
    expect(push).toHaveBeenCalledWith("/es/glossary/qubit");
  });

  it("goes from a Spanish page back to the English one", () => {
    renderAt("/es/pricing");
    act(() => screen.getByRole("button", { name: "en" }).click());
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe("en");
    expect(push).toHaveBeenCalledWith("/pricing");
  });

  it("leaves a Spanish page when English was already the saved choice", () => {
    // Opened from a shared link: the page is Spanish, the saved choice English.
    // Picking English must still navigate, though nothing new is stored.
    localStorage.setItem(LOCALE_STORAGE_KEY, "en");
    renderAt("/es");
    act(() => screen.getByRole("button", { name: "en" }).click());
    expect(push).toHaveBeenCalledWith("/");
  });

  it("re-renders in place on a page with one URL", () => {
    renderAt("/learn/01-foundations");
    act(() => screen.getByRole("button", { name: "es" }).click());
    expect(screen.getByTestId("locale")).toHaveTextContent("es");
    expect(push).not.toHaveBeenCalled();
    expect(replace).not.toHaveBeenCalled();
  });

  it("does nothing when the page is already in the chosen language", () => {
    renderAt("/es/glossary");
    act(() => screen.getByRole("button", { name: "es" }).click());
    expect(push).not.toHaveBeenCalled();
  });
});
