/**
 * The JSON Schemas in public/schemas/ are generated from lib/agent/schemas.ts,
 * whose enums are the code's own lists. A schema that drifts from the code
 * fails here. UPDATE_AGENT_SCHEMAS=1 rewrites them.
 */
import fs from "fs";
import path from "path";
import Ajv2020 from "ajv/dist/2020";
import { SCHEMAS } from "@/lib/agent/schemas";
import { SCHEMA_FILES, type SchemaName } from "@/lib/agent/urls";

const DIR = path.join(__dirname, "..", "..", "public", "schemas");
const render = (name: SchemaName) => `${JSON.stringify(SCHEMAS[name](), null, 2)}\n`;

describe("committed JSON Schemas", () => {
  if (process.env.UPDATE_AGENT_SCHEMAS === "1") {
    fs.mkdirSync(DIR, { recursive: true });
    for (const name of Object.keys(SCHEMA_FILES) as SchemaName[]) {
      fs.writeFileSync(path.join(DIR, SCHEMA_FILES[name]), render(name));
    }
  }

  it.each(Object.keys(SCHEMA_FILES) as SchemaName[])("%s matches the code", (name) => {
    const file = path.join(DIR, SCHEMA_FILES[name]);
    expect(fs.existsSync(file)).toBe(true);
    expect(fs.readFileSync(file, "utf8")).toBe(render(name));
  });

  it.each(Object.keys(SCHEMA_FILES) as SchemaName[])("%s compiles as draft 2020-12", (name) => {
    const ajv = new Ajv2020({ strict: true, allErrors: true });
    ajv.addFormat("uri", true);
    ajv.addFormat("date-time", true);
    expect(() => ajv.compile(SCHEMAS[name]())).not.toThrow();
  });

  it("no file in public/schemas is unaccounted for", () => {
    expect(fs.readdirSync(DIR).sort()).toEqual(Object.values(SCHEMA_FILES).sort());
  });
});
