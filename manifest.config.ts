import { defineManifest } from '@crxjs/vite-plugin';

export default defineManifest({
  manifest_version: 3,
  name: 'KDP Research Assistant',
  version: '0.1.0',
  description:
    'Overlay market research signals onto Amazon search results for KDP authors.',
  permissions: ['storage', 'activeTab', 'scripting', 'tabs'],
  host_permissions: [
    'https://www.amazon.co.uk/*',
    'https://www.amazon.com/*',
  ],
  action: {
    default_popup: 'src/popup/popup.html',
    default_title: 'KDP Research',
  },
  options_page: 'src/options/options.html',
  background: {
    service_worker: 'src/background/service-worker.ts',
    type: 'module',
  },
  content_scripts: [
    {
      matches: [
        'https://www.amazon.co.uk/s*',
        'https://www.amazon.co.uk/*/dp/*',
        'https://www.amazon.com/s*',
        'https://www.amazon.com/*/dp/*',
      ],
      js: ['src/content/content-script.ts'],
      css: ['src/content/content.css'],
    },
  ],
  icons: {
    '16': 'src/assets/icons/icon16.png',
    '48': 'src/assets/icons/icon48.png',
    '128': 'src/assets/icons/icon128.png',
  },
});
