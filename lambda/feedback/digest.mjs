// The weekly summary function. The logic and its tests are in feedback-core.mjs.
import { readFileSync } from "node:fs";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { SNSClient } from "@aws-sdk/client-sns";
import { createDigestCore } from "./feedback-core.mjs";

// Written by `npm run gen:feedback` in web/. Do not edit it by hand.
const questions = JSON.parse(readFileSync(new URL("./questions.json", import.meta.url), "utf8"));

export const handler = createDigestCore({
  ddb: new DynamoDBClient({}),
  sns: new SNSClient({}),
  tableName: process.env.TABLE_NAME,
  topicArn: process.env.TOPIC_ARN,
  questions,
});
