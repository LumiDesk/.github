// Small GitHub REST / raw-content helpers used by update-readme.mjs.
// Only public data is read; the optional token just raises the rate limit and
// is required when running from GitHub Actions.

const API_URL = 'https://api.github.com';
const USER_AGENT = 'lumidesk-readme-bot';

const MANIFESTS_BY_LANGUAGE = {
  JavaScript: ['package.json'],
  TypeScript: ['package.json'],
  Dart: ['pubspec.yaml'],
  Rust: ['Cargo.toml'],
  Python: ['pyproject.toml', 'requirements.txt'],
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchWithRetry(url, options, attempts = 3) {
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const response = await fetch(url, options);
      if (response.status === 429 || response.status >= 500) {
        if (attempt === attempts) return response;
        await sleep(800 * attempt);
        continue;
      }
      return response;
    } catch (error) {
      lastError = error;
      if (attempt === attempts) throw error;
      await sleep(800 * attempt);
    }
  }
  throw lastError;
}

function apiHeaders(token) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': USER_AGENT,
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

async function readJson(response, url) {
  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error(`GitHub API ${response.status} ${response.statusText}\n${url}\n${body}`);
  }
  return response.json();
}

async function mapLimit(items, limit, mapper) {
  const results = new Array(items.length);
  let nextIndex = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (nextIndex < items.length) {
      const index = nextIndex;
      nextIndex += 1;
      results[index] = await mapper(items[index], index);
    }
  });
  await Promise.all(workers);
  return results;
}

async function listPublicRepos(org, headers) {
  const repos = [];
  for (let page = 1; ; page += 1) {
    const url = `${API_URL}/orgs/${encodeURIComponent(org)}/repos?type=public&per_page=100&page=${page}`;
    const response = await fetchWithRetry(url, { headers });
    const batch = await readJson(response, url);
    repos.push(...batch);
    if (batch.length < 100) break;
  }
  return repos;
}

async function fetchLanguages(org, repo, headers) {
  const url = `${API_URL}/repos/${encodeURIComponent(org)}/${encodeURIComponent(repo.name)}/languages`;
  const response = await fetchWithRetry(url, { headers });
  const data = await readJson(response, url);
  return data && typeof data === 'object' && !Array.isArray(data) ? data : {};
}

async function fetchManifests(org, repo) {
  const files = MANIFESTS_BY_LANGUAGE[repo.language] || [];
  const manifests = {};
  const branch = String(repo.default_branch || 'main')
    .split('/')
    .map(encodeURIComponent)
    .join('/');

  for (const file of files) {
    const url = `https://raw.githubusercontent.com/${encodeURIComponent(org)}/${encodeURIComponent(repo.name)}/${branch}/${file}`;
    const response = await fetchWithRetry(url, {
      headers: { 'User-Agent': USER_AGENT },
    });
    if (response.status === 404) continue;
    if (!response.ok) {
      const body = await response.text().catch(() => '');
      throw new Error(`无法读取 ${org}/${repo.name}/${file}：${response.status} ${response.statusText}\n${body}`);
    }
    manifests[file] = await response.text();
  }
  return manifests;
}

/**
 * Fetches public repositories (active and archived, forks/private excluded),
 * together with per-repo language bytes and dependency manifests.
 */
export async function fetchVisibleRepos({ org, selfName, token }) {
  const headers = apiHeaders(token);
  const all = await listPublicRepos(org, headers);
  const visible = all.filter((repo) => !repo.private && !repo.fork && repo.name !== selfName);

  return mapLimit(visible, 6, async (repo) => {
    const [languages, manifests] = await Promise.all([
      fetchLanguages(org, repo, headers),
      fetchManifests(org, repo),
    ]);
    return { ...repo, languages, manifests };
  });
}
