import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig, loadEnv } from 'vite';
import { fetchLastDataUpdate } from './scripts/data-update.mjs';

export default defineConfig(async ({ mode }) => {
  const updatedAt = await fetchLastDataUpdate(fetch, loadEnv(mode, '.', '').GITHUB_TOKEN);
  if (!updatedAt) console.warn('GitHub data-update date unavailable; the site will not substitute today.');
  return {
    plugins: [sveltekit()],
    define: { __TRAINSETS_UPDATED_AT__: JSON.stringify(updatedAt) }
  };
});
