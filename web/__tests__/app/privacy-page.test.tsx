/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";
import PrivacyPage, { metadata } from "@/app/privacy/page";
import { LocaleProvider, translate } from "@/i18n";

function renderPrivacy(locale: "en" | "es" = "en") {
  localStorage.setItem("qc:locale", locale);
  return render(
    <LocaleProvider>
      <PrivacyPage />
    </LocaleProvider>,
  );
}

afterEach(() => {
  localStorage.clear();
});

describe("PrivacyPage", () => {
  it("has honest page metadata", () => {
    expect(metadata.title).toMatch(/privacy/i);
  });

  it("states what is stored, where, and the opt-in email terms", () => {
    renderPrivacy();
    expect(screen.getByRole("heading", { name: "Privacy" })).toBeInTheDocument();
    expect(screen.getByText(/what we store/i)).toBeInTheDocument();
    expect(screen.getAllByText(/us-east-2/).length).toBeGreaterThan(0);
    expect(screen.getByText(/what we don't collect/i)).toBeInTheDocument();
    expect(screen.getAllByText(/no analytics or tracking scripts/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/strictly opt-in/i)).toBeInTheDocument();
    expect(screen.getAllByText(/daily count of how the site is used/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/at most one email every 7 days/i)).toBeInTheDocument();
  });

  it.each(["en", "es"] as const)(
    "names the tutor's real processor in %s: Anthropic, not Amazon Bedrock",
    (locale) => {
      // The tutor moved off Bedrock to Anthropic's first-party API (2026-08-17). A
      // privacy page is exactly the surface that must name where a question actually
      // goes, so the old wording is barred, not just the new one asserted — and it is
      // barred PER LOCALE: an en-only lock recreates the exact gap that let the
      // sponsorship copy outlive its withdrawal (the es half shipped unpinned).
      renderPrivacy(locale);
      expect(screen.getAllByText(/Anthropic/).length).toBeGreaterThan(0);
      expect(screen.queryByText(/Bedrock/)).not.toBeInTheDocument();
      // The hardware-run bullet's justification is spend limits, not a "sponsored
      // budget" nobody holds (qpu-core.mjs LIFETIME_CAP_MICROS = 0).
      expect(screen.queryByText(/sponsor\w*|patrocin\w*/i)).not.toBeInTheDocument();
    },
  );

  it.each(["en", "es"] as const)(
    "in %s: discloses the server-side daily counts, and no longer claims none exist",
    (locale) => {
      // RETARGETED, not deleted, on 2026-09-04. The page used to say "No analytics
      // or tracking scripts — none exist anywhere on this site", and on that day
      // lambda/analytics began counting per-notebook opens and section reach from
      // the web host's access logs. Nothing was added to the browser, so the
      // in-your-browser half is still true and is still asserted; the unqualified
      // "none exist anywhere" half became false and is now BARRED, per locale, in
      // exactly the shape that let the sponsorship copy outlive its withdrawal.
      renderPrivacy(locale);
      expect(screen.queryAllByText(/none exist anywhere/i)).toHaveLength(0);
      expect(screen.queryAllByText(/no existen en ningún lugar/i)).toHaveLength(0);

      // The true half, kept: nothing is added to the page.
      expect(
        screen.getAllByText(locale === "en" ? /tracking scripts in your browser/i : /scripts de seguimiento en tu navegador/i).length,
      ).toBeGreaterThan(0);
      expect(
        screen.getAllByText(locale === "en" ? /no beacon/i : /ninguna baliza/i).length,
      ).toBeGreaterThan(0);

      // The disclosure that makes the code and the copy agree. Both locales must
      // make the SAME claims: daily totals, computed from the host's access logs,
      // grouped by address only while counting and then discarded, keeping
      // nothing that links one day to another.
      //
      // EVERY AGGREGATE THE ROW WRITES IS NAMED HERE. This list was the weaker
      // half of the guard on 2026-09-04: it asserted that a claim the policy makes
      // is one the code honours, but not the converse — that every attribute the
      // daily row expresses is a thing the policy discloses. Two were being stored
      // and not disclosed (which section a day's readers got furthest into, and how
      // many people opened each individual section), plus the daily sign-in count.
      // For a privacy policy the converse is the direction that matters, so the
      // claims below now cover all four curriculum maps in lambda/analytics — per
      // notebook, per section, sections-per-reader, furthest-section — and
      // googleSignIns. If a new attribute joins that row, add its sentence to the
      // policy in BOTH locales and its regex here, in the same change.
      const claims =
        locale === "en"
          ? [
              /daily count of how the site is used/i,
              /how many people signed in/i,
              /opened each lesson notebook/i,
              /opened each course section/i,
              /how many course sections a day's visitors reached/i,
              /which section a day's readers got furthest into/i,
              /access logs/i,
              /grouped by network address/i,
              /discarded, never written down/i,
              /nothing that connects one day to another/i,
            ]
          : [
              /conteo diario de cómo se usa el sitio/i,
              /cuántas iniciaron sesión/i,
              /abrieron cada cuaderno de lección/i,
              /abrieron cada sección del curso/i,
              /a cuántas secciones del curso llegaron las visitas de ese día/i,
              /hasta qué sección llegaron más lejos/i,
              /registros de acceso/i,
              /agrupan por dirección de red/i,
              /se descartan, nunca se anotan/i,
              /nada que enlace un día con otro/i,
            ];
      for (const claim of claims) {
        expect(screen.getAllByText(claim).length).toBeGreaterThan(0);
      }
    },
  );

  // Every field lambda/feedback writes is named here. A new one needs its words
  // in the policy, in both languages, in the same change.
  it.each([
    ["en", [/the answers you picked, your comment, the module, the page's language and the date/i, /no name, email address, account or network address/i, /weekly summary, comments included/i, /about 12 months after you send it/i]],
    ["es", [/las respuestas que elegiste, tu comentario, el módulo, el idioma de la página y la fecha/i, /ningún nombre, correo, cuenta ni dirección de red/i, /resumen semanal, con los comentarios/i, /unos 12 meses después/i]],
  ] as const)("in %s: says what module feedback stores, who reads it and for how long", (locale, claims) => {
    renderPrivacy(locale);
    for (const claim of claims) expect(document.body).toHaveTextContent(claim);
  });

  // The owner's decision of 2026-12-21: no app gets a member's email address or
  // password. The page used to say Learn stored both, and offered Google.
  it.each([
    ["en", /your email address and password stay with qdev/i, /your account email|google/i],
    ["es", /tu correo y tu contraseña se quedan en qdev/i, /el correo de tu cuenta|google/i],
  ] as const)("in %s: says QDEV holds the address and the password, and Learn gets neither", (locale, says, barred) => {
    renderPrivacy(locale);
    expect(screen.getByText(says)).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent(barred);
  });

  it.each([
    ["en", /signed out is removed too if you tick the box/],
    ["es", /sin iniciar sesión también se elimina si marcas la casilla/],
  ] as const)("in %s: says what deleting leaves unless asked", (locale, box) => {
    renderPrivacy(locale);
    expect(screen.getByText(box)).toBeInTheDocument();
  });

  describe("what closing an account costs", () => {
    const saved = { ...process.env };
    afterEach(() => {
      process.env = { ...saved };
    });
    const cases = [
      ["en", /you lose any unused credits, bought ones included/],
      ["es", /pierdes los créditos sin usar, también los que compraste/],
    ] as const;

    it.each(cases)("in %s: is not mentioned while nothing is sold", (locale, credits) => {
      renderPrivacy(locale);
      expect(document.body).not.toHaveTextContent(credits);
    });

    it.each(cases)("in %s: is stated once billing is on", (locale, credits) => {
      process.env.NEXT_PUBLIC_BILLING_URL = "https://billing.test";
      process.env.NEXT_PUBLIC_COGNITO_USER_POOL_ID = "us-east-2_TestPool";
      process.env.NEXT_PUBLIC_COGNITO_CLIENT_ID = "client";
      process.env.NEXT_PUBLIC_COGNITO_DOMAIN = "auth.test";
      process.env.NEXT_PUBLIC_AWS_REGION = "us-east-2";
      renderPrivacy(locale);
      expect(document.body).toHaveTextContent(credits);
    });
  });

  it("points at the real deletion control and gives a contact", () => {
    renderPrivacy();
    // Named exactly as the workspace button is.
    expect(screen.getByText(new RegExp(`"${translate("en", "deleteAccount.title")}"`))).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /close your qdev account/i })).toHaveAttribute(
      "href",
      "https://quantumdev.io/account/#settings-close",
    );
    const mail = screen.getByRole("link", { name: /info@quantumdev\.io/ });
    expect(mail).toHaveAttribute("href", "mailto:info@quantumdev.io");
  });

  // The tutor keeps records once it charges. The page names them in the same build
  // that switches it on, and stays as it was until then.
  it.each(["en", "es"] as const)("says what the paid tutor keeps, in %s, only while there is one", (locale) => {
    const claims =
      locale === "en"
        ? [/how many free questions you have used/i, /plan and credit balance, and the credits set aside while an answer is being written/i, /30 days: your account's id, the model, the token counts and the credits/i, /do not keep the question or the answer/i, /deleting your data from your workspace does not remove/i]
        : [/cuántas preguntas gratis has usado/i, /los créditos apartados mientras se escribe una respuesta/i, /30 días: el identificador de tu cuenta, el modelo, la cantidad de tokens y los créditos/i, /no guardamos la pregunta ni la respuesta/i, /borrar tus datos desde tu espacio de trabajo no elimina/i];
    const { container: off, unmount } = renderPrivacy(locale);
    for (const claim of claims) expect(off.textContent).not.toMatch(claim);
    unmount();

    const settings = {
      NEXT_PUBLIC_TUTOR_URL: "https://tutor.example/",
      NEXT_PUBLIC_TUTOR_METERED: "1",
      NEXT_PUBLIC_COGNITO_USER_POOL_ID: "us-east-2_Pool",
      NEXT_PUBLIC_COGNITO_CLIENT_ID: "client",
      NEXT_PUBLIC_COGNITO_DOMAIN: "auth.example.com",
      NEXT_PUBLIC_AWS_REGION: "us-east-2",
    };
    Object.assign(process.env, settings);
    try {
      const { container: on } = renderPrivacy(locale);
      for (const claim of claims) expect(on.textContent).toMatch(claim);
      expect(on.textContent).not.toContain("privacyUi.");
      expect(on.textContent).toContain("2026-12-26");
    } finally {
      for (const k of Object.keys(settings)) delete process.env[k];
    }
  });

  it("carries its last-updated date", () => {
    renderPrivacy();
    // Moves with the claims. Amended 2026-09-04 to disclose the aggregate
    // telemetry, 2026-12-06 when the contact address became QDEV's, and
    // 2026-12-26 when signing in moved to QDEV's own page. A policy change nobody can date is one nobody can audit.
    expect(screen.getByText(/last updated 2026-12-26/i)).toBeInTheDocument();
  });
});
