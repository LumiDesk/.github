// Derives the tech-stack section from repository metadata and manifests.
// Nothing in the generated section is hand-maintained in the READMEs.

const FRAMEWORK_RULES = [
  {
    name: 'React',
    test: (ctx) => ctx.has('react', 'react-dom') || ctx.hasTopic('react'),
  },
  {
    name: 'Next.js',
    test: (ctx) => ctx.has('next') || ctx.hasTopic('nextjs', 'next.js') || ctx.text.includes('next.js'),
  },
  {
    name: 'Vue',
    test: (ctx) => ctx.has('vue') || ctx.hasTopic('vue', 'vuejs', 'vue3'),
  },
  {
    name: 'Vite',
    test: (ctx) => ctx.has('vite', '@vitejs/plugin-react', '@vitejs/plugin-vue') || ctx.hasTopic('vite'),
  },
  {
    name: 'Tailwind CSS',
    test: (ctx) => ctx.has('tailwindcss', '@tailwindcss/vite', '@tailwindcss/postcss') || ctx.text.includes('tailwind'),
  },
  {
    name: 'Flutter',
    test: (ctx) => ctx.has('flutter') || ctx.hasTopic('flutter', 'flutter-app') || ctx.text.includes('flutter'),
  },
  {
    name: 'Taro',
    test: (ctx) => ctx.hasPrefix('@tarojs/') || ctx.hasTopic('taro') || ctx.text.includes('taro'),
  },
  {
    name: 'egui',
    test: (ctx) => ctx.has('egui', 'eframe') || ctx.hasTopic('egui'),
  },
  {
    name: 'Neutralino',
    test: (ctx) => ctx.has('@neutralinojs/lib') || ctx.hasTopic('neutralino', 'neutralinojs'),
  },
];

const TOOL_RULES = [
  {
    name: 'Android',
    test: (ctx) => ctx.hasTopic('android') || /\bandroid\b/.test(ctx.text),
  },
  {
    name: 'Browser Extension',
    test: (ctx) =>
      ctx.hasTopic('browser-extension', 'chrome-extension', 'edge-extension', 'firefox-extension') ||
      ctx.text.includes('browser extension'),
  },
  {
    name: 'VS Code Extension',
    test: (ctx) =>
      ctx.has('@types/vscode', '@vscode/vsce') ||
      ctx.hasTopic('vscode-extension') ||
      ctx.text.includes('vs code extension'),
  },
  {
    name: 'DeepSeek Harness',
    test: (ctx) =>
      ctx.has('@deepseek-ai/cordis', '@deepseek-ai/dsh-tools') ||
      Boolean(ctx.engines?.dsh) ||
      ctx.hasTopic('deepseek-harness', 'dsh-plugin', 'dsh') ||
      ctx.text.includes('deepseek harness'),
  },
  {
    name: 'Cordis',
    test: (ctx) =>
      ctx.has('@deepseek-ai/cordis') || ctx.hasTopic('cordis', 'cordis-plugin'),
  },
  {
    name: 'Hexo',
    test: (ctx) => ctx.has('hexo') || ctx.hasTopic('hexo', 'hexo-theme') || ctx.text.includes('hexo'),
  },
  {
    name: 'Node.js',
    test: (ctx) =>
      ctx.hasPackageJson ||
      ctx.hasTopic('nodejs', 'node.js') ||
      ctx.text.includes('node.js') ||
      ctx.text.includes('nodejs'),
  },
  {
    name: 'SQLite',
    test: (ctx) =>
      ctx.has('sqflite', 'sqflite_common', 'sqlite3', 'better-sqlite3') || ctx.hasTopic('sqlite'),
  },
  {
    name: 'FFmpeg',
    test: (ctx) => ctx.has('ffmpeg', 'ffmpeg-python', 'fluent-ffmpeg') || ctx.text.includes('ffmpeg'),
  },
  {
    name: 'Model Context Protocol',
    test: (ctx) =>
      ctx.has('@modelcontextprotocol/sdk') || ctx.hasTopic('mcp', 'model-context-protocol'),
  },
];

const LANGUAGE_BADGES = {
  TypeScript: { color: '3178C6', logo: 'typescript', logoColor: 'white' },
  JavaScript: { color: 'F7DF1E', logo: 'javascript', logoColor: 'black' },
  Dart: { color: '0175C2', logo: 'dart', logoColor: 'white' },
  Rust: { color: '000000', logo: 'rust', logoColor: 'white' },
  Python: { color: '3776AB', logo: 'python', logoColor: 'white' },
  Kotlin: { color: '7F52FF', logo: 'kotlin', logoColor: 'white' },
  Vue: { color: '4FC08D', logo: 'vuedotjs', logoColor: 'white' },
  Shell: { color: '4EAA25', logo: 'gnubash', logoColor: 'white' },
  HTML: { color: 'E34F26', logo: 'html5', logoColor: 'white' },
  CSS: { color: '1572B6', logo: 'css3', logoColor: 'white' },
};

const TOOL_BADGES = {
  React: { color: '20232A', logo: 'react', logoColor: '61DAFB' },
  'Next.js': { color: '000000', logo: 'nextdotjs', logoColor: 'white' },
  Vue: { label: 'Vue.js', color: '4FC08D', logo: 'vuedotjs', logoColor: 'white' },
  Vite: { color: '646CFF', logo: 'vite', logoColor: 'white' },
  'Tailwind CSS': { color: '06B6D4', logo: 'tailwindcss', logoColor: 'white' },
  Flutter: { color: '02569B', logo: 'flutter', logoColor: 'white' },
  Taro: { color: '3B82F6' },
  egui: { color: 'E9772D' },
  Neutralino: { color: 'F89901' },
  Android: { color: '3DDC84', logo: 'android', logoColor: 'white' },
  'Browser Extension': { color: '4F46E5' },
  'VS Code Extension': { color: '007ACC' },
  'DeepSeek Harness': { color: '4D6BFE' },
  Cordis: { color: '6D5EFC' },
  Hexo: { color: '0E83CD', logo: 'hexo', logoColor: 'white' },
  'Node.js': { color: '5FA04E', logo: 'nodedotjs', logoColor: 'white' },
  SQLite: { color: '003B57', logo: 'sqlite', logoColor: 'white' },
  FFmpeg: { color: '007808', logo: 'ffmpeg', logoColor: 'white' },
  'Model Context Protocol': { color: '111827' },
};

function parsePackageJson(text) {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function addPubspecDeps(text, deps) {
  if (!text) return;
  let inDependencies = false;
  for (const rawLine of text.split(/\r?\n/)) {
    if (/^\S/.test(rawLine)) {
      inDependencies = /^(dependencies|dev_dependencies):/.test(rawLine.trim());
      continue;
    }
    if (!inDependencies) continue;
    const match = /^  ([A-Za-z0-9_-]+):/.exec(rawLine);
    if (match) deps.add(match[1]);
  }
}

function addCargoDeps(text, deps) {
  if (!text) return;
  let inDependencies = false;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, '').trim();
    if (!line) continue;
    const section = /^\[([^\]]+)\]/.exec(line);
    if (section) {
      const name = section[1];
      if (name === 'dependencies' || name === 'workspace.dependencies') {
        inDependencies = true;
      } else if (name.startsWith('dependencies.')) {
        deps.add(name.slice('dependencies.'.length).split('.')[0]);
        inDependencies = false;
      } else {
        inDependencies = false;
      }
      continue;
    }
    if (!inDependencies) continue;
    const match = /^([A-Za-z0-9_-]+)\s*=/.exec(line);
    if (match) deps.add(match[1]);
  }
}

function dependencyName(spec) {
  return String(spec)
    .trim()
    .replace(/^['"]|['"]$/g, '')
    .split(/[<>=!~;\[\s]/)[0]
    .toLowerCase();
}

function addPythonDeps(manifests, deps) {
  const pyproject = manifests['pyproject.toml'] || '';
  for (const block of pyproject.matchAll(/dependencies\s*=\s*\[([\s\S]*?)\]/g)) {
    for (const entry of block[1].matchAll(/["']([^"']+)["']/g)) {
      const name = dependencyName(entry[1]);
      if (name) deps.add(name);
    }
  }
  const requirements = manifests['requirements.txt'] || '';
  for (const rawLine of requirements.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, '').trim();
    if (!line || line.startsWith('-')) continue;
    const name = dependencyName(line);
    if (name) deps.add(name);
  }
}

function buildContext(repo) {
  const manifests = repo.manifests || {};
  const pkg = parsePackageJson(manifests['package.json']);
  const deps = new Set();
  if (pkg) {
    for (const field of ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies']) {
      for (const name of Object.keys(pkg[field] || {})) deps.add(name);
    }
  }
  addPubspecDeps(manifests['pubspec.yaml'], deps);
  addCargoDeps(manifests['Cargo.toml'], deps);
  addPythonDeps(manifests, deps);

  const topics = new Set((repo.topics || []).map((topic) => String(topic).toLowerCase()));
  const text = `${repo.name} ${repo.description || ''} ${(repo.topics || []).join(' ')}`.toLowerCase();
  return {
    deps,
    topics,
    text,
    engines: pkg?.engines || {},
    hasPackageJson: Boolean(manifests['package.json']),
    has: (...names) => names.some((name) => deps.has(name)),
    hasPrefix: (prefix) => [...deps].some((name) => name.startsWith(prefix)),
    hasTopic: (...names) => names.some((name) => topics.has(name)),
  };
}

function sortByFrequency(items) {
  return items.sort((a, b) => b.count - a.count || a.order - b.order);
}

function detectRules(repos, rules) {
  const counts = new Map();
  repos.forEach((repo) => {
    const ctx = buildContext(repo);
    rules.forEach((rule, order) => {
      if (!rule.test(ctx)) return;
      const current = counts.get(rule.name) || { name: rule.name, count: 0, order };
      current.count += 1;
      counts.set(rule.name, current);
    });
  });
  return sortByFrequency([...counts.values()]);
}

function primaryLanguages(repos) {
  const counts = new Map();
  repos.forEach((repo) => {
    if (!repo.language) return;
    const current = counts.get(repo.language) || { name: repo.language, count: 0, order: counts.size };
    current.count += 1;
    counts.set(repo.language, current);
  });
  return [...counts.values()].sort(
    (a, b) => b.count - a.count || a.name.localeCompare(b.name),
  );
}

function shieldsLabel(name) {
  return name.replace(/_/g, '__').replace(/-/g, '--').replace(/ /g, '_');
}

function badgeUrl(name, spec) {
  const label = shieldsLabel(spec.label || name);
  const query = ['style=flat-square'];
  if (spec.logo) {
    query.push(`logo=${spec.logo}`, `logoColor=${spec.logoColor || 'white'}`);
  }
  return `https://img.shields.io/badge/${label}-${spec.color}?${query.join('&')}`;
}

function badgeLine(items, fallbackSpec) {
  return items
    .map(({ name }) => {
      const spec = fallbackSpec(name) || { color: '555555' };
      return `![${name.replace(/\]/g, '\\]')}](${badgeUrl(name, spec)})`;
    })
    .join(' ');
}

/**
 * Returns Markdown for the generated tech-stack section.
 * labels: { languages, frameworks, tools }
 */
export function buildTechStack(repos, labels) {
  const languages = primaryLanguages(repos);
  const frameworks = detectRules(repos, FRAMEWORK_RULES);
  const tools = detectRules(repos, TOOL_RULES);

  const languageSpec = (name) => LANGUAGE_BADGES[name];
  const toolSpec = (name) => TOOL_BADGES[name];

  const sections = [];
  if (languages.length) {
    sections.push(`**${labels.languages}**\n\n${badgeLine(languages, languageSpec)}`);
  }
  if (frameworks.length) {
    sections.push(`**${labels.frameworks}**\n\n${badgeLine(frameworks, toolSpec)}`);
  }
  if (tools.length) {
    sections.push(`**${labels.tools}**\n\n${badgeLine(tools, toolSpec)}`);
  }
  return sections.join('\n\n');
}
