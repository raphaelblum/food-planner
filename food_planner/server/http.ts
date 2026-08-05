/**
 * Response with a status code; 422 carries the field errors the editor
 * shows. The fields are spelled out because Node's TypeScript stripping
 * only erases types and can't transpile parameter properties.
 */
export class HttpError extends Error {
  status: number;
  payload: unknown;

  constructor(status: number, payload: unknown) {
    super(`HTTP ${status}`);
    this.status = status;
    this.payload = payload;
  }
}

/** An HttpError whose payload is just a message for the user. */
export function httpMessage(status: number, message: string): HttpError {
  return new HttpError(status, { error: message });
}
