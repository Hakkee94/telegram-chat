// Статическая версия (GitHub Pages) собирается без сервера. Флаг задаётся
// при сборке и переключает запросы к GREEN-API на прямой режим.
export const STATIC_HOSTING = process.env.NEXT_PUBLIC_STATIC_HOSTING === 'true';
