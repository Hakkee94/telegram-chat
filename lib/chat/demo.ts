import type {Chat, Message} from './model';

// Демо-режим: пример переписки без Telegram и GREEN-API. Позволяет посмотреть
// интерфейс, не регистрируясь в сервисе. Персонажи и сообщения выдуманные.

const MINUTE = 60_000;

type Author = 'me' | 'them';

// gap — сколько минут прошло с предыдущего сообщения.
type Line = [author: Author, text: string, gap: number];

type Script = {
  id: string;
  name: string;
  phone?: string;
  lastAgo: number;
  lines: Line[];
  summary: string[];
};

const scripts: Script[] = [
  {
    id: 'demo-marina',
    name: 'Марина Ковалёва',
    phone: '79000000001',
    lastAgo: 4 * MINUTE,
    lines: [
      ['them', 'Привет! Посмотрела обновление главной страницы — стало заметно чище', 0],
      ['me', 'Спасибо. Ещё двигаю блок с отзывами, на планшете он прижимался к краю', 2],
      ['them', 'Видела. И заметила одну вещь: на ширине 360 заголовок переносится на три строки', 3],
      ['me', 'Да, подтверждаю. Сделаю для него отдельный размер на мобильных и соберу вечером', 4],
      ['them', 'Отлично. Скинь ссылку на превью, как будет готово', 2],
      ['me', 'Отправлю после девяти. Заодно покажу тёмную тему', 38],
      ['them', 'Договорились. И не забудь: встреча в четверг в 12:00', 65],
      ['them', 'Если удобно, добавь меня в чат с дизайнерами', 1],
    ],
    summary: [
      'Марина посмотрела обновление главной страницы — стало чище.',
      'В работе блок отзывов: отступы на планшете и размер заголовка для ширины 360.',
      'Ссылку на превью и тёмную тему Дэвид отправит после девяти вечера.',
      'Встреча в четверг в 12:00; Марину нужно добавить в чат с дизайнерами.',
    ],
  },
  {
    id: 'demo-design',
    name: 'Дизайн-команда',
    lastAgo: 26 * 60 * MINUTE,
    lines: [
      ['them', 'Выложили макеты личного кабинета в Figma, версия 2.3', 0],
      ['me', 'Спасибо, беру в работу. Цвета брать из библиотеки или из макета?', 24],
      ['them', 'Из библиотеки: в макете два цвета устарели', 6],
      ['me', 'Понял. Иконки тоже оттуда же?', 11],
      ['them', 'Да. Иконки 20 px, обводка 1.5', 3],
    ],
    summary: [
      'Макеты личного кабинета готовы: Figma, версия 2.3.',
      'Цвета и иконки брать из библиотеки — в макете есть устаревшие цвета.',
      'Иконки 20 px, обводка 1.5.',
    ],
  },
  {
    id: 'demo-maksim',
    name: 'Максим Петров',
    phone: '79000000002',
    lastAgo: 27 * 60 * MINUTE,
    lines: [
      ['them', 'Давид, добрый день! Передаю новости по вакансии фронтендера: заказчику понравились ваши проекты', 0],
      ['me', 'Добрый день! Отлично, что понравились. Какие дальше шаги?', 9],
      ['them', 'Техническое собеседование на этой неделе. Удобно в среду после 16:00?', 14],
      ['me', 'Да, в 16:30 подойдёт', 3],
      ['them', 'Записал. Ссылку пришлю за час до начала. Спросят про React и работу с API', 7],
      ['me', 'Принял, подготовлюсь. Спасибо!', 2],
    ],
    summary: [
      'Заказчику понравились проекты, отклик прошёл дальше.',
      'Техническое собеседование в среду в 16:30, ссылку пришлют за час.',
      'К подготовке: React и работа с API.',
    ],
  },
];

// Ответы-заготовки чередуются по кругу.
const replies = [
  'Принято! Это демо-ответ: сообщение осталось в браузере и никуда не отправилось.',
  'В демо отвечает заготовка. Подключите свой Telegram через меню — и переписка станет настоящей.',
  'Кстати, справа вверху есть кнопка с искрами — там пример ИИ-резюме этой переписки.',
];

export const DEMO_CHAT_IDS = scripts.map((script) => script.id);

// Собирает чаты с «живым» временем: последнее сообщение Марины — несколько минут назад.
export function buildDemoChats(now = Date.now()): Chat[] {
  return scripts.map((script) => {
    const times: number[] = [];
    let time = now - script.lastAgo;

    for (let index = script.lines.length - 1; index >= 0; index -= 1) {
      times[index] = time;
      time -= script.lines[index][2] * MINUTE;
    }

    return {
      id: script.id,
      name: script.name,
      phone: script.phone,
      messages: script.lines.map((line, index) => toMessage(script.id, index, line, times[index])),
    };
  });
}

export function demoReply(step: number): string {
  return replies[Math.abs(Math.trunc(step)) % replies.length];
}

// Пример резюме для каждого демо-чата.
export function demoSummary(chatId: string): string[] {
  return scripts.find((script) => script.id === chatId)?.summary ?? [];
}

function toMessage(chatId: string, index: number, line: Line, time: number): Message {
  const [author, text] = line;
  return {
    id: `${chatId}-${index}`,
    text,
    time,
    outgoing: author === 'me',
    status: author === 'me' ? 'read' : undefined,
  };
}
