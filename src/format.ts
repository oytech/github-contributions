import { EOL } from "node:os";

import type { Contributions, Diff } from "./types.js";

export function format_as_markdown(contributions: Contributions): string {
  // TODO double space gets lost in terminal output
  const GFM_BREAKLINE = "  " + EOL;
  const bold = (text: string | number) => `**${text}**`;
  const link = (text: string, url: string) => `[${text}](${url})`;
  const subscript = (text: string) => `<sup>${text}</sup>`;
  const suffix = (num: number) => (num > 1 ? "s" : "");

  let markdown = bold(contributions.date.year) + GFM_BREAKLINE;

  contributions.repos
    .toSorted((a, b) => b.issues.length + b.prs.length - a.issues.length - a.prs.length)
    .forEach((repo) => {
      markdown += link(repo.path, repo.url);

      if (repo.prs.length > 0) {
        const num = repo.prs.length;
        const add = (a: Diff, b: Diff): Diff => ({
          additions: a.additions + b.additions,
          deletions: a.deletions + b.deletions
        });
        const diff = repo.prs.reduce((sum: Diff, pr) => add(sum, pr), { additions: 0, deletions: 0 });
        const prs = `${num} PR${suffix(num)} (+${diff.additions} -${diff.deletions})`;

        markdown += " | " + link(bold(prs), repo.prs_url);
      }

      if (repo.issues.length > 0) {
        const num = repo.issues.length;
        const issues = `${num} issue${suffix(num)}`;

        markdown += " | " + link(bold(issues), repo.issues_url);
      }
      markdown += GFM_BREAKLINE;
      markdown += subscript(`☆ ${repo.stars} | ${repo.lang}`) + GFM_BREAKLINE;
    });

  const project_link = link("oytech/github-contributions", "https://github.com/oytech/github-contributions");
  markdown += EOL;
  markdown += subscript(`Generated on ${contributions.date.toString()} with ${project_link}`);
  return markdown;
}
