// The public POST /feedback function. The logic and its tests are in
// feedback-core.mjs.
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { createSubmitCore } from "./feedback-core.mjs";

// Written by `npm run gen:feedback` in web/. Do not edit it by hand.
const questions = JSON.parse(readFileSync(new URL("./questions.json", import.meta.url), "utf8"));

export const handler = createSubmitCore({
  ddb: new DynamoDBClient({}),
  tableName: process.env.TABLE_NAME,
  questions,
  newId: randomUUID,
});
