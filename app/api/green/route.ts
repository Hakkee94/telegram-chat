import type {ApiMethod} from '@/lib/chat/api';
import {
  buildGreenRequest,
  greenErrorMessage,
  GreenRequestError,
  type GreenPayload,
  type GreenRequest,
} from '@/lib/chat/green-request';

type GreenCredentials = {
  apiUrl: string;
  idInstance: string;
  apiTokenInstance: string;
};

type RequestBody = {
  credentials?: GreenCredentials;
  method?: ApiMethod;
  payload?: GreenPayload;
};

const json = (value: unknown, status = 200) =>
  Response.json(value, {
    status,
    headers: {'Cache-Control': 'no-store'},
  });

// Серверный прокси к GREEN-API: собирает запрос по общим правилам
// (проверка данных и белого списка адресов) и объясняет ошибки сервиса.
export async function POST(request: Request) {
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) {
    return json({error: 'Запрос с другого сайта запрещён.'}, 403);
  }

  try {
    const raw = await request.text();
    if (raw.length > 24096) {
      return json({error: 'Слишком большой запрос.'}, 413);
    }

    const body = JSON.parse(raw) as RequestBody;
    const credentials = body.credentials;
    const method = body.method;

    if (!credentials || !method) {
      return json({error: 'Проверьте данные подключения GREEN-API.'}, 400);
    }

    const green = prepare(credentials, method, body.payload);
    if ('error' in green) {
      return json({error: green.error}, green.status);
    }

    const upstream = await fetch(green.url, {
      method: green.method,
      headers: {'Content-Type': 'application/json'},
      body: green.body,
      redirect: 'manual',
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(40960)]),
      cache: 'no-store',
    });

    if (upstream.status >= 300 && upstream.status < 400) {
      return json({error: 'GREEN-API вернул перенаправление. Проверьте apiUrl.'}, 502);
    }

    if (!upstream.ok) {
      return json({error: greenErrorMessage(upstream.status)}, upstream.status);
    }

    return json(await upstream.json());
  } catch (error) {
    if (error instanceof SyntaxError) {
      return json({error: 'Некорректный формат запроса.'}, 400);
    }

    const details = error instanceof Error && error.message ? ` (${error.message})` : '';
    return json({error: `Нет ответа от GREEN-API. Проверьте apiUrl и подключение инстанса${details}`}, 502);
  }
}

type Prepared = GreenRequest | {error: string; status: number};

function prepare(
  credentials: GreenCredentials,
  method: ApiMethod,
  payload?: GreenPayload,
): Prepared {
  try {
    return buildGreenRequest(credentials, method, payload);
  } catch (error) {
    if (error instanceof GreenRequestError) {
      return {error: error.message, status: error.status};
    }
    throw error;
  }
}
