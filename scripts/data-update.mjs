// Resolve once per build, not once per visitor. GitHub defaults to main.
// Unauthenticated calls share a small hourly limit per IP, which build machines often exhaust, so
// vite.config.ts passes GITHUB_TOKEN (read-only is enough) from the build environment when it's set.
/** @param {typeof fetch} [fetcher] @param {string} [token] */
export async function fetchLastDataUpdate(fetcher = fetch, token) {
  try {
    const response = await fetcher('https://api.github.com/repos/PratyushBalaji/trainset-tracker/commits?path=trainsets.json&per_page=1', {
      headers: { Accept: 'application/vnd.github+json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      signal: AbortSignal.timeout(5000)
    });
    if (!response.ok) return null;
    const commits = await response.json();
    const timestamp = Array.isArray(commits) ? commits[0]?.commit?.committer?.date : undefined;
    return typeof timestamp === 'string' && !Number.isNaN(Date.parse(timestamp)) ? timestamp : null;
  } catch {
    return null;
  }
}
