export async function privateApi<T>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  const response = await fetch(path, {
    method,
    credentials: "same-origin",
    headers:
      body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(30000),
  });
  const result = await response.json().catch(() => ({
    error: "The server could not be reached. Your order is kept for retry.",
  }));
  if (!response.ok)
    throw new Error(result?.error ?? "The request could not be completed.");
  return result as T;
}
