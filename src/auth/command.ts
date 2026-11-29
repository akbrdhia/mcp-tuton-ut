import { ToolFailure } from "../mcp/errors.js";
import { requestMoodleToken } from "./login.js";
import { promptConfirm, promptPassword, promptUsername } from "./prompts.js";
import { readStoredConfig, writeStoredConfig } from "./storage.js";
const MOODLE_URL = "https://elearning.ut.ac.id";

export async function runLogin(): Promise<void> {
  const existing = readStoredConfig();
  if (existing && await promptConfirm("A saved Moodle token was found. Use it?", true)) {
    console.log(`Using saved Moodle token from ${existing.moodleUrl}`);
    return;
  }

  const username = (await promptUsername()).trim();
  if (!username) throw new ToolFailure("INVALID_ARGUMENT", "A UT email or Moodle username is required.");

  const password = await promptPassword();
  if (!password) throw new ToolFailure("INVALID_ARGUMENT", "A Moodle password is required.");

  const token = await requestMoodleToken(MOODLE_URL, { username, password });
  const path = writeStoredConfig({ moodleUrl: MOODLE_URL, token });
  console.log(`Login successful. Moodle token saved to ${path}`);
}
