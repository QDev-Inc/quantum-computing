/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ProgressBackup } from "@/components/progress-backup";
import { RunbookDashboard } from "@/components/runbook-dashboard";
import { LocaleProvider } from "@/i18n";
import { BACKUP_FORMAT } from "@/lib/progress-backup";
import { resetLocalDeletions } from "@/lib/progress-merge";

const backup = (progress: Record<string, string>, browser: Record<string, string> = {}) =>
  JSON.stringify({ format: BACKUP_FORMAT, version: 1, exportedAt: "2026-12-20T00:00:00.000Z", progress, browser });

/** jsdom's File has no text(); the component reads a chosen file through it. */
function chosen(text: string, name = "backup.json"): File {
  const f = new File([text], name, { type: "application/json" });
  Object.defineProperty(f, "text", { value: () => Promise.resolve(text) });
  return f;
}

function choose(file: File) {
  const input = document.querySelector<HTMLInputElement>("[data-backup-file]")!;
  fireEvent.change(input, { target: { files: [file] } });
}

const outcome = () => document.querySelector("[data-backup-outcome]");

beforeEach(() => {
  localStorage.clear();
  resetLocalDeletions();
});

describe("ProgressBackup", () => {
  it("is on the Runbook, with or without progress", () => {
    render(<RunbookDashboard />);
    expect(screen.getByRole("button", { name: "Download my progress" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Restore from file" })).toBeInTheDocument();
  });

  it("downloads a JSON file of the learner's progress", async () => {
    const user = userEvent.setup();
    localStorage.setItem("qc:section:01-foundations", "1");
    localStorage.setItem("ql-read:01-foundations", "0,1");
    let saved: Blob | null = null;
    URL.createObjectURL = jest.fn((blob: Blob) => {
      saved = blob;
      return "blob:backup";
    });
    URL.revokeObjectURL = jest.fn();
    const click = jest.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      expect(this.download).toMatch(/^quantum-learner-progress-\d{4}-\d{2}-\d{2}\.json$/);
      expect(this.getAttribute("href")).toBe("blob:backup");
    });
    render(<ProgressBackup />);
    await user.click(screen.getByRole("button", { name: "Download my progress" }));
    expect(click).toHaveBeenCalledTimes(1);
    expect(saved).not.toBeNull();
    expect(saved!.type).toBe("application/json");
    expect(outcome()).toHaveAttribute("data-backup-outcome", "done");
    expect(outcome()).toHaveTextContent(/^Downloaded\. quantum-learner-progress-/);
    click.mockRestore();
  });

  it("says so, and downloads nothing, when there is no progress yet", async () => {
    const user = userEvent.setup();
    URL.createObjectURL = jest.fn();
    render(<ProgressBackup />);
    await user.click(screen.getByRole("button", { name: "Download my progress" }));
    expect(URL.createObjectURL).not.toHaveBeenCalled();
    expect(outcome()).toHaveTextContent("Nothing to download. This browser has no progress yet.");
  });

  it("restores a file, merging it with what is here, and reports the count", async () => {
    localStorage.setItem("qc:section:00-prereqs", "1");
    render(<ProgressBackup />);
    choose(chosen(backup({ "qc:section:01-foundations": "1", "qc:section:00-prereqs": "1" }, { "ql-read:01-foundations": "0,2" })));
    await waitFor(() => expect(outcome()).toHaveTextContent("Restored. 2 items added or updated."));
    expect(outcome()).toHaveAttribute("data-backup-outcome", "done");
    expect(localStorage.getItem("qc:section:01-foundations")).toBe("1");
    expect(localStorage.getItem("qc:section:00-prereqs")).toBe("1");
    expect(localStorage.getItem("ql-read:01-foundations")).toBe("0,2");
  });

  it("refuses a file that is not a backup, in words and by a dashed rule, and changes nothing", async () => {
    localStorage.setItem("qc:section:00-prereqs", "1");
    render(<ProgressBackup />);
    choose(chosen('{"qc:section:01-foundations":"1"}'));
    await waitFor(() => expect(outcome()).toHaveTextContent("Not restored. That file is not a progress backup. Nothing was changed."));
    expect(outcome()).toHaveAttribute("data-backup-outcome", "refused");
    expect(outcome()!.className).toContain("border-dashed");
    expect(Object.keys(localStorage)).toEqual(["qc:section:00-prereqs"]);
  });

  it("copies the backup as text, and the same text restores in another browser", async () => {
    const user = userEvent.setup();
    const writeText = jest.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    localStorage.setItem("qc:section:01-foundations", "1");
    localStorage.setItem("ql-read:01-foundations", "0,1");
    const { unmount } = render(<ProgressBackup />);
    await user.click(screen.getByRole("button", { name: "Copy backup as text" }));
    const field = screen.getByRole("textbox", { name: "Backup text" }) as HTMLTextAreaElement;
    expect(field).toHaveAttribute("readonly");
    expect(writeText).toHaveBeenCalledWith(field.value);
    expect(JSON.parse(field.value).format).toBe(BACKUP_FORMAT);
    expect(outcome()).toHaveTextContent("Copied.");
    const text = field.value;
    unmount();

    localStorage.clear();
    resetLocalDeletions();
    render(<ProgressBackup />);
    const restoreButton = screen.getByRole("button", { name: "Restore from text" });
    expect(restoreButton).toBeDisabled();
    fireEvent.change(screen.getByRole("textbox", { name: "Paste a backup" }), { target: { value: text } });
    await user.click(restoreButton);
    expect(outcome()).toHaveTextContent(/^Restored\./);
    expect(localStorage.getItem("qc:section:01-foundations")).toBe("1");
    expect(localStorage.getItem("ql-read:01-foundations")).toBe("0,1");
  });

  it("refuses a pasted text that is not a backup with the same words as a bad file", async () => {
    localStorage.setItem("qc:section:00-prereqs", "1");
    render(<ProgressBackup />);
    fireEvent.change(screen.getByRole("textbox", { name: "Paste a backup" }), { target: { value: "not json" } });
    fireEvent.click(screen.getByRole("button", { name: "Restore from text" }));
    expect(outcome()).toHaveTextContent("Not restored. That file is not a progress backup. Nothing was changed.");
    expect(outcome()).toHaveAttribute("data-backup-outcome", "refused");
    expect(Object.keys(localStorage)).toEqual(["qc:section:00-prereqs"]);
  });

  it("says how many entries of a file it left out", async () => {
    render(<ProgressBackup />);
    choose(chosen(backup({ "qc:section:01-foundations": "1", "qc:o:someone:section:x": "1" })));
    await waitFor(() =>
      expect(outcome()).toHaveTextContent("Restored. 1 item added or updated. 1 entry was not valid and was left out."),
    );
    expect(localStorage.getItem("qc:o:someone:section:x")).toBeNull();
  });

  it.each([
    ["only entries that are not valid", backup({ "qc:o:someone:section:x": "1", "qc:section:x": "yes" }), " 2 entries were not valid and were left out."],
    ["no entries at all", backup({}), ""],
    ["only a language choice", backup({ "qc:locale": "es" }), ""],
    [
      "only a card dated in the future",
      backup({
        "qc:card:challenge:later": JSON.stringify({ reps: 1, lapses: 0, stability: 4, difficulty: 5, dueEpochDay: 99_000, lastEpochDay: 98_990 }),
      }),
      " 1 entry was not valid and was left out.",
    ],
  ])("does not say Restored for a file with %s", async (_name, text, left) => {
    localStorage.setItem("qc:section:00-prereqs", "1");
    render(<ProgressBackup />);
    choose(chosen(text));
    await waitFor(() =>
      expect(outcome()).toHaveTextContent(`Not restored. That file had no progress in it. Nothing was changed.${left}`),
    );
    expect(outcome()).toHaveAttribute("data-backup-outcome", "refused");
    expect(outcome()!.className).toContain("border-dashed");
    expect(Object.keys(localStorage)).toEqual(["qc:section:00-prereqs"]);
  });

  it("says already here only for a file whose progress this browser holds", async () => {
    localStorage.setItem("qc:section:00-prereqs", "1");
    render(<ProgressBackup />);
    choose(chosen(backup({ "qc:section:00-prereqs": "1" })));
    await waitFor(() => expect(outcome()).toHaveTextContent("Restored. Everything in that file was already here."));
    expect(outcome()).toHaveAttribute("data-backup-outcome", "done");
  });

  it("refuses an oversized file without reading it", async () => {
    render(<ProgressBackup />);
    const big = new File(["{}"], "big.json", { type: "application/json" });
    const text = jest.fn(() => Promise.resolve("{}"));
    Object.defineProperty(big, "text", { value: text });
    Object.defineProperty(big, "size", { value: 50_000_000 });
    choose(big);
    await waitFor(() => expect(outcome()).toHaveTextContent("Not restored. That file is too large"));
    expect(text).not.toHaveBeenCalled();
  });

  it("speaks Spanish to a Spanish reader", () => {
    localStorage.setItem("qc:locale", "es");
    render(
      <LocaleProvider>
        <ProgressBackup />
      </LocaleProvider>,
    );
    return waitFor(() => expect(screen.getByRole("button", { name: "Descargar mi progreso" })).toBeInTheDocument());
  });
});
