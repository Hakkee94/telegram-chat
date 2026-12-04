import type {ApiMethod, Credentials} from './api';

// Правила запроса к GREEN-API, общие для двух режимов: серверного прокси
// (/api/green) и прямых запросов из браузера в статической версии.
// Только чистые функции — без fetch.

const allowedMethods = new Set<ApiMethod>([
  'getStateInstance',
  'getSettings',
  'checkAccount',
  'sendMessage',
  'receiveNotification',
  'deleteNotification',
]);

const allowedHost = /^(?:\d+\.)?api\.green-api\.com$/;

export type GreenPayload = {
  chatId?: string;
  message?: string;
  phoneNumber?: number;
  receiptId?: number;
};

export type GreenRequest = {
  url: string;
  method: 'GET' | 'POST' | 'DELETE';
  body?: string;
};

// Что ушло в запрос неверно. Статус 400 получает клиент,
// как и раньше отдавал прокси.
export class GreenRequestError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
    this.name = 'GreenRequestError';
  }
}

// Собирает адрес, HTTP-метод и тело запроса или объясняет, что неверно.
export function buildGreenRequest(
  credentials: Credentials,
  method: ApiMethod,
  payload?: GreenPayload,
): GreenRequest {
  if (!isValidCredentials(credentials) || !allowedMethods.has(method)) {
    throw new GreenRequestError('Проверьте данные подключения GREEN-API.');
  }

  let base: URL;
  try {
    base = new URL(credentials.apiUrl);
  } catch {
    throw new GreenRequestError('Проверьте формат apiUrl.');
  }

  if (!isAllowedApiUrl(base)) {
    throw new GreenRequestError('Адрес сервиса GREEN-API указан неверно.');
  }

  const payloadError = validatePayload(method, payload);
  if (payloadError) {
    throw new GreenRequestError(payloadError);
  }

  return {
    url: buildApiUrl(base, credentials, method, payload),
    method: httpMethod(method),
    body: requestPayload(method, payload),
  };
}

// Человекочитаемое объяснение статуса ответа GREEN-API.
export function greenErrorMessage(status: number): string {
  const messages: Record<number, string> = {
    400: 'GREEN-API отклонил запрос. Проверьте данные и настройки инстанса.',
    401: 'Неверные учётные данные GREEN-API.',
    403: 'Доступ запрещён. Проверьте токен, тариф и ограничения аккаунта.',
    404: 'Инстанс не найден. Проверьте ID инстанса.',
    429: 'Слишком много запросов. Подождите немного.',
    469: 'Telegram ограничил проверку номеров. Попробуйте позже.',
  };

  return messages[status] || `GREEN-API временно недоступен (HTTP ${status}).`;
}

function isValidCredentials(credentials: Credentials): boolean {
  return (
    typeof credentials.apiUrl === 'string' &&
    /^\d{6,20}$/.test(credentials.idInstance) &&
    /^[a-zA-Z0-9_-]{10,256}$/.test(credentials.apiTokenInstance)
  );
}

// Адрес должен вести в официальный сервис: белый список хостов
// не даёт отправить токен пользователя на чужой сервер.
function isAllowedApiUrl(url: URL): boolean {
  return (
    url.protocol === 'https:' &&
    allowedHost.test(url.hostname) &&
    !url.port &&
    !url.username &&
    !url.password &&
    !url.search &&
    !url.hash &&
    url.pathname === '/'
  );
}

function buildApiUrl(
  base: URL,
  credentials: Credentials,
  method: ApiMethod,
  payload?: GreenPayload,
): string {
  const url = `${base.origin}/waInstance${credentials.idInstance}/${method}/${credentials.apiTokenInstance}`;
  if (method === 'receiveNotification') {
    return `${url}?receiveTimeout=25`;
  }
  if (method === 'deleteNotification') {
    return `${url}/${payload?.receiptId}`;
  }
  return url;
}

function httpMethod(method: ApiMethod): 'GET' | 'POST' | 'DELETE' {
  if (method === 'deleteNotification') return 'DELETE';
  if (method === 'sendMessage' || method === 'checkAccount') return 'POST';
  return 'GET';
}

function requestPayload(method: ApiMethod, payload?: GreenPayload): string | undefined {
  if (method === 'sendMessage') {
    return JSON.stringify({chatId: payload?.chatId, message: payload?.message});
  }
  if (method === 'checkAccount') {
    return JSON.stringify({phoneNumber: payload?.phoneNumber});
  }
}

function validatePayload(method: ApiMethod, payload?: GreenPayload): string | null {
  if (method === 'sendMessage') {
    const validChatId = typeof payload?.chatId === 'string' && /^-?\d+(?:@c\.us)?$/.test(payload.chatId);
    const validMessage = typeof payload?.message === 'string' && payload.message.trim().length > 0 && payload.message.length <= 4096;
    if (!validChatId || !validMessage) {
      return 'Некорректный получатель или текст. Лимит — 4096 символов.';
    }
  }

  if (method === 'checkAccount' && !/^[1-9]\d{6,14}$/.test(String(payload?.phoneNumber))) {
    return 'Проверьте номер телефона.';
  }

  if (method === 'deleteNotification' && (!Number.isSafeInteger(payload?.receiptId) || (payload?.receiptId ?? -1) < 0)) {
    return 'Некорректное уведомление.';
  }

  return null;
}
