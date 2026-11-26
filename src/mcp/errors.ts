export type ToolErrorCode =
  | "AUTH_REQUIRED"
  | "PERMISSION_DENIED"
  | "NOT_FOUND"
  | "INVALID_ARGUMENT"
  | "FUNCTION_UNAVAILABLE"
  | "UPSTREAM_UNAVAILABLE"
  | "UPSTREAM_ERROR"
  | "INVALID_UPSTREAM_RESPONSE"
  | "RATE_LIMITED"
  | "INTERNAL_ERROR";

export class ToolFailure extends Error {
  readonly code: ToolErrorCode;
  readonly retryable: boolean;

  constructor(code: ToolErrorCode, message: string, retryable = false) {
    super(message);
    this.name = "ToolFailure";
    this.code = code;
    this.retryable = retryable;
  }
}

export function toolSuccess<T>(data: T, warnings: string[] = []) {
  const structuredContent = { ok: true as const, data, warnings };
  return {
    content: [{ type: "text" as const, text: JSON.stringify(structuredContent, null, 2) }],
    structuredContent,
  };
}

export function toolError(error: unknown) {
  const failure = error instanceof ToolFailure
    ? error
    : new ToolFailure("INTERNAL_ERROR", "The request failed because of an internal server error.");

  const structuredContent = {
    ok: false as const,
    error: {
      code: failure.code,
      message: failure.message,
      retryable: failure.retryable,
    },
  };

  return {
    content: [{ type: "text" as const, text: JSON.stringify(structuredContent, null, 2) }],
    structuredContent,
    isError: true as const,
  };
}
