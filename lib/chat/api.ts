import {buildGreenRequest, greenErrorMessage, type GreenPayload} from './green-request';
import {STATIC_HOSTING} from './runtime';

export type Credentials = {
  apiUrl: string;
  idInstance: string;
  apiTokenInstance: string;
};

export type ApiMethod =
  | 'getStateInstance'
  | 'getSettings'
  | 'checkAccount'
  | 'sendMessage'
  | 'receiveNotification'
  | 'deleteNotification';

export class ApiError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
    this.name = 'ApiError';
  }
}

// Один вход для всего приложения. С сервером запрос идёт через прокси
// /api/green, в статической версии — к GREEN-API прямо из браузера
// (сервис разрешает такие запросы).
export async function callApi<T>(
  credentials: Credentials,
  method: ApiMethod,
  payload?: GreenPayload,
  signal?: AbortSignal,
): Promise<T> {
  return STATIC_HOSTING
    ? callDirect<T>(credentials, method, payload, signal)
    : callViaProxy<T>(credentials, method, payload, signal);
}

async function callViaProxy<T>(
  credentials: Credentials,
  method: ApiMethod,
  payload?: GreenPayload,
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch('/api/green', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({credentials, method, payload}),
    signal,
    cache: 'no-store',
  });

  const result = (await response.json()) as {error?: string};
  if (!response.ok) {
    throw new ApiError(result.error || 'Не удалось выполнить запрос.', response.status);
  }

  return result as T;
}

const DIRECT_TIMEOUT_MS = 40960;

async function callDirect<T>(
  credentials: Credentials,
  method: ApiMethod,
  payload?: GreenPayload,
  signal?: AbortSignal,
): Promise<T> {
  const {url, method: verb, body} = buildGreenRequest(credentials, method, payload);
  const timeout = AbortSignal.timeout(DIRECT_TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetch(url, {
      method: verb,
      headers: body ? {'Content-Type': 'application/json'} : undefined,
      body,
      redirect: 'manual',
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      cache: 'no-store',
    });
  } catch (requestError) {
    if (signal?.aborted) throw requestError;
    throw new ApiError('Нет ответа от GREEN-API. Проверьте apiUrl и подключение инстанса.', 502);
  }

  if (response.type === 'opaqueredirect') {
    throw new ApiError('GREEN-API вернул перенаправление. Проверьте apiUrl.', 502);
  }

  if (!response.ok) {
    throw new ApiError(greenErrorMessage(response.status), response.status);
  }

  const raw = await response.text();
  return (raw ? JSON.parse(raw) : null) as T;
}

export function errorText(error: unknown): string {
  return error instanceof Error
    ? error.message
    : 'Не удалось выполнить запрос. Попробуйте ещё раз.';
}

export function delay(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }

    const timer = setTimeout(() => {
      signal.removeEventListener('abort', cancel);
      resolve();
    }, ms);

    function cancel() {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    }

    signal.addEventListener('abort', cancel, {once: true});
  });
}
