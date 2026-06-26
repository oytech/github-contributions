export interface Diff {
  additions: number;
  deletions: number;
}

export interface Pr extends Diff {
  url: string;
}

export interface Issue {
  url: string;
}

export interface Repo {
  url: string;
  path: string;
  stars: number;
  lang: string | undefined;
  prs: Pr[];
  prs_url: string;
  issues: Issue[];
  issues_url: string;
}

export interface Contributions {
  repos: Repo[];
  date: Temporal.PlainDate;
}
