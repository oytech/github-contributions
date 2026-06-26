import { parseArgs } from "node:util";
import { Octokit } from "@octokit/core";
import os from "node:os";
import fs from "node:fs";
import path from "node:path";
import querystring from "node:querystring";
import type { Repo } from "./types.js";
import { format_as_markdown } from "./format.js";

// TODO min node version for Temporal?
const today = Temporal.Now.plainDateISO();
const options = {
  cache: { type: "boolean", default: false, short: "c" },
  debug: { type: "boolean", default: false, short: "d" },
  help: { type: "boolean", default: false, short: "h" },
  min: { type: "string", default: "3", short: "m" },
  output: { type: "string", default: "Contributions.md", short: "o" },
  token: { type: "string", short: "t" },
  year: { type: "string", default: `${today.year}`, short: "y" }
} as const;

const help = `$ pnpm cli --token GITHUB_TOKEN

Options:
  --cache, -c                 enable Github API reponses caching (default: false)
  --help, -h                  print help
  --min, -m <NUMBER>          min contributions (prs + issues) for repo to be included (default: ${options.min.default})
  --output, -o <FILENAME>     markdown output file (default: ${options.output.default})
  --token, -t <GITHUB_TOKEN>  Github API token (required)
  --year, -y <YEAR>           year for which contributions will be fetched (default: ${options.year.default})
`;
// TODO error handling
// TODO no PRs diff option
// TODO create main?
const args = parseArgs({ options });

if (!args.values.token || args.values.help) {
  console.log(help);
  process.exit(0);
}

const octokit = new Octokit({ auth: args.values.token });

if (args.values.debug) {
  octokit.hook.after("request", async (response, options) => {
    console.log(`${options.method} ${options.url}: ${response.status}`);
  });
}

let fetch_pr = async (url: string) => {
  return (await octokit.request(`GET ${url}`)).data;
};

// Extract fetch & cache logic somewhere
if (args.values.cache) {
  // TODO cache in .cache not tmp
  const temp = path.join(os.tmpdir(), "github-contributions-cache");

  if (!fs.existsSync(temp)) {
    fs.mkdirSync(temp);
  }

  fetch_pr = async (url: string) => {
    let file = url.replace("https://api.github.com/repos/", "");
    file += ".json";
    file = path.join(temp, file);
    if (fs.existsSync(file)) {
      return JSON.parse(fs.readFileSync(file, "utf8"));
    } else {
      const data = (await octokit.request(`GET ${url}`)).data;
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, JSON.stringify(data), { flag: "w" });
      return data;
    }
  };
}

const {
  data: { login }
} = await octokit.request("/user");

// TODO allow different user?
console.log(`Fetching contributions for ${login}`);

const repos: Record<string, Repo> = {};

const year = parseInt(args.values.year);
const start = new Temporal.PlainDate(year, 1, 1).toString();
const end = new Temporal.PlainDate(year, 12, 31).toString();
const ISSUE_QUERY = `author:${login} created:${start}..${end} is:issue`;
const PRS_QUERY = `author:${login} created:${start}..${end} is:pr is:merged`;

// TODO handle many pages
// TODO ignore issues & PRs in private repos
const issues = await octokit.request("GET /search/issues", {
  q: ISSUE_QUERY,
  per_page: 100
});

const prs = await octokit.request("GET /search/issues", {
  q: PRS_QUERY,
  per_page: 100
});

async function fetch_repo(url: string): Promise<Repo> {
  const repo = await octokit.request(`GET ${url}`);
  const langs = await octokit.request(`GET ${repo.data.languages_url}`);
  const html_url = repo.data.html_url;
  return {
    url: html_url,
    path: extract_repo_path(url),
    prs: [],
    prs_url: `${html_url}/pulls?q=${querystring.escape(PRS_QUERY)}`,
    issues: [],
    issues_url: `${html_url}/issues?q=${querystring.escape(ISSUE_QUERY)}`,
    stars: repo.data.stargazers_count,
    // TODO make sure langs are sorted
    lang: Object.keys(langs.data)[0]
  };
}

// TODO check
function extract_repo_path(url: string) {
  return url.match(/[^\/]+\/[^\/]+$/)![0];
}

const repo_urls = new Set<string>();
issues.data.items.forEach((item) => repo_urls.add(item.repository_url));
prs.data.items.forEach((item) => repo_urls.add(item.repository_url));

console.log(`Found ${prs.data.items.length} prs and ${issues.data.items.length} issues across ${repo_urls.size} repos`);

const total = prs.data.items.length + repo_urls.size;
let items = 0;

function progress_bar(progress: number) {
  const barWidth = 30;
  const filledWidth = Math.floor((progress / 100) * barWidth);
  const emptyWidth = barWidth - filledWidth;
  const progressBar = "█".repeat(filledWidth) + "▒".repeat(emptyWidth);
  return `${progressBar} ${progress}%`;
}

// TODO refactor
function progress() {
  if (process.stdout.isTTY) {
    items++;
    process.stdout.clearLine(0);
    process.stdout.cursorTo(0);
    process.stdout.write(`Fetching: ${progress_bar(Math.floor((items / total) * 100))}`);
  }
}

// TODO fetch in parallel with rate limiting
for (const url of repo_urls) {
  const repo = await fetch_repo(url);
  repos[repo.path] = repo;
  progress();
}

for (const item of issues.data.items) {
  const path = extract_repo_path(item.repository_url);
  const url = item.html_url;
  repos[path]?.issues.push({ url: url });
}

for (const item of prs.data.items) {
  const path = extract_repo_path(item.repository_url);
  const url = item.html_url;
  const pr = await fetch_pr(item.pull_request!.url!);

  repos[path]?.prs.push({
    url: url,
    additions: pr.additions,
    deletions: pr.deletions
  });
  progress();
}

const min = parseInt(args.values.min);
const contributions = {
  repos: Object.values(repos).filter((repo) => repo.issues.length + repo.prs.length >= min),
  date: today
};

fs.writeFileSync(args.values.output, format_as_markdown(contributions), { flag: "w" });
console.log();
console.log(`Contributions summary written to ${args.values.output}`);
