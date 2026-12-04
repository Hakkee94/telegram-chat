import type { NextConfig } from 'next';

// Статическая версия для GitHub Pages собирается с флагами
// STATIC_EXPORT=true BASE_PATH=/telegram-chat — без серверных маршрутов.
// Как именно — описано в .github/workflows/deploy-pages.yml.
const staticExportConfig: NextConfig = {output: 'export'};
const basePath = process.env.BASE_PATH || '';

const nextConfig: NextConfig = {
  devIndicators: false,
  ...(basePath ? {basePath} : {}),
  ...(process.env.STATIC_EXPORT === 'true' ? staticExportConfig : {}),
};

export default nextConfig;
