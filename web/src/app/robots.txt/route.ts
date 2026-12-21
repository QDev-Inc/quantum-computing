// robots.txt, from lib/agent/robots.ts (why it has no Disallow is explained there).
import { robotsTxt } from "@/lib/agent/robots";

export const dynamic = "force-static";

export function GET() {
  return new Response(robotsTxt(), { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
