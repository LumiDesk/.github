#!/usr/bin/env node
// 自动刷新 LumiDesk 组织主页：项目表（活跃 / 已归档）、技术栈、Star 历史快照与 SVG 图表。
//
// 用法：
//   node scripts/update-readme.mjs            # 拉取公开仓库并更新所有生成内容
//   GITHUB_TOKEN=xxx node scripts/...         # 可选：带 token 提高 API 速率上限（CI 中自动提供）
//
// 只读取「公开」仓库，不暴露私有仓库。生成区域由 README 中的标记界定，请勿手动编辑标记之间
// 的内容。所有生成的 SVG 同时提供 light / dark 两套，配合 <picture> 在 GitHub 上自动切换。

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchVisibleRepos } from './lib/github.mjs';
import { buildTechStack } from './lib/tech-stack.mjs';
import {
  THEMES,
  PALETTES,
  renderStatsSvg,
  renderStarHistorySvg,
  renderLanguagesSvg,
  renderRepositoriesSvg,
  renderChartsRowSvg,
} from './lib/charts.mjs';

const ORG = 'LumiDesk';
const SELF = '.github'; // 主页仓库自身，不列入项目表

const REPOS_START = '<!-- REPOS:START -->';
const REPOS_END = '<!-- REPOS:END -->';
const TECH_START = '<!-- TECH:START -->';
const TECH_END = '<!-- TECH:END -->';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const HISTORY_FILE = join(ROOT, 'data', 'star-history.json');

const LOCALES = [
  { lang: 'en', readme: 'profile/README.md', assets: 'profile/assets/en' },
  { lang: 'zh', readme: 'profile/README.zh-CN.md', assets: 'profile/assets/zh' },
];

const LABELS = {
  en: {
    // 统计卡片 + 图表
    activeProjects: 'Active projects',
    archivedProjects: 'Archived projects',
    totalStars: 'Total stars',
    primaryLanguages: 'Primary languages',
    starHistoryTitle: 'Star history',
    starHistorySubtitle: 'Cumulative stars across all public repositories',
    historyCaption: (month) => `total stars · since ${month}`,
    languageMixTitle: 'Language mix',
    languageMixSubtitle: 'Share of code by language across all public repositories',
    repos: 'repos',
    other: 'Other',
    noLanguageData: 'No language data yet',
    mostStarredTitle: 'Most starred',
    mostStarredSubtitle: 'Stars by repository',
    noStars: 'No stars yet — stay tuned.',
    repositoriesFooter: (starred, total, shown) =>
      starred > shown
        ? `${starred} of ${total} repositories have stars · showing top ${shown}`
        : `${starred} of ${total} repositories have stars`,
    // 项目表
    activeHeading: 'Active projects',
    archivedHeading: 'Archived projects',
    archivedNote: 'Retired projects kept for reference — no longer maintained.',
    table: { project: 'Project', description: 'Description', language: 'Language', stars: 'Stars' },
    emptyActive: 'No active projects yet — stay tuned.',
    emptyArchived: 'No archived projects.',
    // 技术栈
    tech: { languages: 'Languages', frameworks: 'Frameworks & UI', tools: 'Platforms & Tools' },
  },
  zh: {
    activeProjects: '活跃项目',
    archivedProjects: '已归档项目',
    totalStars: '累计 Star',
    primaryLanguages: '主要语言',
    starHistoryTitle: 'Star 增长趋势',
    starHistorySubtitle: '全部公开仓库的累计 Star 数',
    historyCaption: (month) => `累计 Star · 自 ${month} 起`,
    languageMixTitle: '语言分布',
    languageMixSubtitle: '按代码量统计全部公开仓库',
    repos: '个仓库',
    other: '其他',
    noLanguageData: '暂无语言数据',
    mostStarredTitle: 'Star 最多的项目',
    mostStarredSubtitle: '按仓库统计 Star 数',
    noStars: '暂无 Star，敬请期待。',
    repositoriesFooter: (starred, total, shown) =>
      starred > shown
        ? `共 ${total} 个仓库 · ${starred} 个获得 Star · 仅展示前 ${shown}`
        : `共 ${total} 个仓库 · ${starred} 个获得 Star`,
    activeHeading: '活跃项目',
    archivedHeading: '已归档项目',
    archivedNote: '已停止维护的项目，保留作为参考。',
    table: { project: '项目', description: '简介', language: '语言', stars: 'Stars' },
    emptyActive: '暂无活跃项目，敬请期待。',
    emptyArchived: '暂无已归档项目。',
    tech: { languages: '语言', frameworks: '框架与界面', tools: '平台与工具' },
  },
};

const changedFiles = [];

function normalizeNewlines(text) {
  return String(text).replace(/\r\n/g, '\n');
}

async function writeIfChanged(relativePath, content) {
  const absolutePath = join(ROOT, relativePath);
  const next = normalizeNewlines(content);
  let current = null;
  try {
    current = normalizeNewlines(await readFile(absolutePath, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  if (current === next) return false;
  await mkdir(dirname(absolutePath), { recursive: true });
  await writeFile(absolutePath, next);
  changedFiles.push(relativePath);
  return true;
}

function formatInt(value) {
  return new Intl.NumberFormat('en-US').format(Number(value) || 0);
}

function cell(text) {
  return String(text || '')
    .replace(/\|/g, '\\|')
    .replace(/\r?\n/g, ' ')
    .trim();
}

function sortByStars(a, b) {
  return (
    b.stargazers_count - a.stargazers_count ||
    new Date(b.pushed_at) - new Date(a.pushed_at) ||
    a.name.localeCompare(b.name)
  );
}

function buildTable(repos, labels) {
  const header = [
    `| ${labels.table.project} | ${labels.table.description} | ${labels.table.language} | ${labels.table.stars} |`,
    '| --- | --- | --- | :---: |',
  ];
  const rows = repos.map((repo) => {
    const name = `[${repo.name}](${repo.html_url})`;
    const description = cell(repo.description) || '—';
    const language = repo.language || '—';
    return `| ${name} | ${description} | ${language} | ${formatInt(repo.stargazers_count)} |`;
  });
  return [...header, ...rows].join('\n');
}

function buildReposMarkdown(repos, labels) {
  const active = repos.filter((repo) => !repo.archived).sort(sortByStars);
  const archived = repos.filter((repo) => repo.archived).sort(sortByStars);
  const parts = [];

  parts.push(`### ${labels.activeHeading} · ${active.length}`);
  parts.push(active.length ? buildTable(active, labels) : `_${labels.emptyActive}_`);

  parts.push(`### ${labels.archivedHeading} · ${archived.length}`);
  if (archived.length) parts.push(`> ${labels.archivedNote}`);
  parts.push(archived.length ? buildTable(archived, labels) : `_${labels.emptyArchived}_`);

  return parts.join('\n\n');
}

function replaceRegion(text, startMarker, endMarker, body, fileName) {
  const start = text.indexOf(startMarker);
  if (start === -1) {
    throw new Error(`未在 ${fileName} 中找到标记 ${startMarker}，请先放好成对的标记。`);
  }
  const end = text.indexOf(endMarker, start + startMarker.length);
  if (end === -1) {
    throw new Error(`未在 ${fileName} 中找到标记 ${endMarker}，请先放好成对的标记。`);
  }
  return `${text.slice(0, start + startMarker.length)}\n\n${body.trim()}\n\n${text.slice(end)}`;
}

async function loadStarHistory() {
  try {
    const parsed = JSON.parse(await readFile(HISTORY_FILE, 'utf8'));
    if (!Array.isArray(parsed)) throw new Error('star-history.json 必须是数组。');
    return parsed
      .filter((point) => point && typeof point.date === 'string' && Number.isFinite(point.stars))
      .map((point) => ({ date: point.date, stars: point.stars }));
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
}

async function updateStarHistory(totalStars) {
  const history = await loadStarHistory();
  const today = new Date().toISOString().slice(0, 10);
  const last = history[history.length - 1];

  if (!last) {
    history.push({ date: today, stars: totalStars });
  } else if (last.stars !== totalStars) {
    if (last.date === today) {
      last.stars = totalStars;
    } else {
      history.push({ date: today, stars: totalStars });
    }
  }

  history.sort((a, b) => a.date.localeCompare(b.date));
  await writeIfChanged('data/star-history.json', `${JSON.stringify(history, null, 2)}\n`);
  return history;
}

function aggregateLanguages(repos) {
  const totals = new Map();
  for (const repo of repos) {
    for (const [name, bytes] of Object.entries(repo.languages || {})) {
      totals.set(name, (totals.get(name) || 0) + bytes);
    }
  }
  return [...totals.entries()]
    .map(([name, bytes]) => ({ name, bytes }))
    .filter((item) => item.bytes > 0)
    .sort((a, b) => b.bytes - a.bytes || a.name.localeCompare(b.name));
}

async function main() {
  const repos = await fetchVisibleRepos({
    org: ORG,
    selfName: SELF,
    token: process.env.GITHUB_TOKEN || '',
  });

  const active = repos.filter((repo) => !repo.archived);
  const archived = repos.filter((repo) => repo.archived);
  const totalStars = repos.reduce((sum, repo) => sum + repo.stargazers_count, 0);
  const primaryLanguages = new Set(repos.map((repo) => repo.language).filter(Boolean));
  const languages = aggregateLanguages(repos);
  const history = await updateStarHistory(totalStars);
  const stats = {
    active: active.length,
    archived: archived.length,
    stars: totalStars,
    languages: primaryLanguages.size,
  };
  const sortedByStars = [...repos].sort(sortByStars);
  const repoChartData = {
    repositories: sortedByStars,
    totalRepos: repos.length,
    starredCount: sortedByStars.filter((repo) => repo.stargazers_count > 0).length,
  };

  // 更新两份 README 的生成区域
  for (const locale of LOCALES) {
    const labels = LABELS[locale.lang];
    const absolutePath = join(ROOT, locale.readme);
    let text = normalizeNewlines(await readFile(absolutePath, 'utf8'));
    text = replaceRegion(
      text,
      REPOS_START,
      REPOS_END,
      buildReposMarkdown(repos, labels),
      locale.readme,
    );
    text = replaceRegion(
      text,
      TECH_START,
      TECH_END,
      buildTechStack(repos, labels.tech),
      locale.readme,
    );
    await writeIfChanged(locale.readme, text);
  }

  // 生成 light / dark SVG 图表（每种语言各一套）
  for (const locale of LOCALES) {
    const labels = LABELS[locale.lang];
    for (const theme of THEMES) {
      const palette = PALETTES[theme];
      await writeIfChanged(
        `${locale.assets}/stats-${theme}.svg`,
        renderStatsSvg(stats, labels, palette),
      );
      await writeIfChanged(
        `${locale.assets}/star-history-${theme}.svg`,
        renderStarHistorySvg(history, labels, palette),
      );
      await writeIfChanged(
        `${locale.assets}/languages-${theme}.svg`,
        renderLanguagesSvg({ languages, repoCount: repos.length }, labels, palette),
      );
      await writeIfChanged(
        `${locale.assets}/repositories-${theme}.svg`,
        renderRepositoriesSvg(repoChartData, labels, palette),
      );
      await writeIfChanged(
        `${locale.assets}/charts-row-${theme}.svg`,
        renderChartsRowSvg(
          { languages, repoCount: repos.length, ...repoChartData },
          labels,
          palette,
        ),
      );
    }
  }

  console.log(
    `公开项目 ${repos.length} 个（活跃 ${active.length}，已归档 ${archived.length}），` +
      `Stars ${totalStars}，主语言 ${primaryLanguages.size} 种，聚合语言 ${languages.length} 种。`,
  );
  if (changedFiles.length) {
    console.log(`已更新 ${changedFiles.length} 个文件：\n- ${changedFiles.join('\n- ')}`);
  } else {
    console.log('所有生成内容均已是最新，无文件改动。');
  }
}

main().catch((error) => {
  console.error(error.message || error);
  process.exit(1);
});
