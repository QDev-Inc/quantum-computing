import type { Metadata } from "next";
import { PlaygroundBench } from "@/components/playground/playground-bench";
import { PlaygroundHeader } from "@/components/playground/playground-header";
import { SITE_NAME } from "@/lib/site";

export const metadata: Metadata = {
  title: `Playground — ${SITE_NAME}`,
  robots: { index: false, follow: false },
  description:
    "A live four-qubit circuit sandbox: sketch a circuit in the qsim gate language and watch the exact quantum state respond as you type, sample measurement shots, export OpenQASM 3.0, and hand a finished circuit to real quantum hardware.",
};

export default function PlaygroundPage() {
  return (
    <div className="relative overflow-hidden">
      <div className="relative max-w-6xl px-5 md:px-8 py-16">
        <PlaygroundHeader />
        <PlaygroundBench />
      </div>
    </div>
  );
}
