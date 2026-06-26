CLI to fetch Github contributions (PRs & issues) and print summary in Markdown.

Build:
```shell
pnpm install
pnpm build
```

Run:
```shell
pnpm cli --help
```

```shell
$ pnpm cli --token GITHUB_TOKEN

Options:
  --cache, -c                 enable Github API reponses caching (default: false)
  --help, -h                  print help
  --min, -m <NUMBER>          min contributions (prs + issues) for repo to be included (default: 3)
  --output, -o <FILENAME>     markdown output file (default: Contributions.md)
  --token, -t <GITHUB_TOKEN>  Github API token (required)
  --year, -y <YEAR>           year for which contributions will be fetched (default: 2026)
```
