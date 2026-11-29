import { once } from "node:events";
import { createInterface, type Interface } from "node:readline/promises";
import { Writable } from "node:stream";
import { ToolFailure } from "../mcp/errors.js";

function requireTerminal(): void {
  if (!process.stdin.isTTY) {
    throw new ToolFailure("INVALID_ARGUMENT", "Login requires an interactive terminal.");
  }
}

function cancelOnClose(rl: Interface): Promise<never> {
  return Promise.race([
    once(rl, "SIGINT").then(() => {
      throw new ToolFailure("INVALID_ARGUMENT", "Login cancelled.");
    }),
    once(rl, "close").then(() => {
      throw new ToolFailure("INVALID_ARGUMENT", "Login cancelled.");
    }),
  ]);
}

async function readPrompt(rl: Interface, question: Promise<string>): Promise<string> {
  try {
    return await Promise.race([question, cancelOnClose(rl)]);
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new ToolFailure("INVALID_ARGUMENT", "Login cancelled.");
    }
    throw error;
  }
}

export async function promptText(message: string): Promise<string> {
  requireTerminal();
  const rl = createInterface({ input: process.stdin, output: process.stderr, terminal: true });
  try {
    return await readPrompt(rl, rl.question(message));
  } finally {
    rl.close();
  }
}

export async function promptConfirm(message: string, defaultValue = false): Promise<boolean> {
  const suffix = defaultValue ? " [Y/n]: " : " [y/N]: ";
  while (true) {
    const answer = (await promptText(`${message}${suffix}`)).trim().toLowerCase();
    if (!answer) return defaultValue;
    if (answer === "y" || answer === "yes") return true;
    if (answer === "n" || answer === "no") return false;
    console.error("Please answer yes or no.");
  }
}

export async function promptUsername(): Promise<string> {
  return promptText("UT email or Moodle username: ");
}

export async function promptPassword(): Promise<string> {
  requireTerminal();
  const silentOutput = new Writable({
    write(_chunk, _encoding, callback) {
      callback();
    },
  });
  const rl = createInterface({ input: process.stdin, output: silentOutput, terminal: true });
  process.stderr.write("Password: ");

  try {
    return await readPrompt(rl, rl.question(""));
  } finally {
    rl.close();
    process.stderr.write("\n");
  }
}
