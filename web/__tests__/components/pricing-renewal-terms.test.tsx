/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";
import { RenewalTerms } from "@/components/pricing/renewal-terms";

jest.mock("@/lib/site", () => ({ ...jest.requireActual("@/lib/site"), TERMS_URL: null }));
const site = jest.requireMock("@/lib/site") as { TERMS_URL: string | null };

test("links to the terms only once there is a page to link to", () => {
  const { rerender } = render(<RenewalTerms id="t" priceUsd={19} />);
  expect(screen.getByText(/\$19 every month\. Renews automatically/)).toHaveAttribute("id", "t");
  expect(screen.queryByRole("link")).not.toBeInTheDocument();
  site.TERMS_URL = "https://quantumdev.io/terms";
  rerender(<RenewalTerms id="t" priceUsd={19} />);
  expect(screen.getByRole("link", { name: "Read the subscription terms" })).toHaveAttribute(
    "href",
    "https://quantumdev.io/terms",
  );
});
