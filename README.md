# anw-data

Data pipelines and visualisations for Action Network Worldwide. Each mini project is
self-contained; its results can be embedded in public pages (portal or elsewhere).

## Layout

    projects/<name>/
      README.md    goal, sources with licences, how to rerun, known weaknesses
      pipeline/    fetch and build scripts
      data/        published datasets (data/raw/ is gitignored)
      web/         visualisation
    shared/        code used by two or more projects

## Projects

| Project | What it shows | State |
|---|---|---|
| [climate-hotspots](projects/climate-hotspots/) | Climate pressure and funding gaps per country | Prototype, partly recovered |

## Publishing to GitHub Pages

Work on `development`, open a pull request into `main` (`check.yml` verifies every published project), and
merge: `.github/workflows/pages.yml` then deploys. Nothing deploys until the repository variable
`PAGES_ENABLED` is `true`, so the site stays off while licences are open. The workflow publishes every project that has a
`publish` field in its `package.json` to `<site>/<project>/`, with an index page at `<site>/`:

```json
"publish": { "title": "Shown on the index", "description": "One sentence." }
```

A project qualifies when:

- `yarn verify` (typecheck, tests, build) passes and the build writes `dist/index.html`;
- the build uses relative paths (Vite: `base: './'`), because it is served from a subfolder;
- the data it ships is only data whose licence is settled in its README (anything still gitignored is
  not in the checkout, so it is not published), and the page itself lists sources and licences;
- the folder name is lower-case letters, digits and dashes: it becomes the URL.

Run it locally with `node scripts/build-site.mjs --build-only` (then open `_site/index.html` over a
local server). Set the repository variable `PAGES_CNAME` (for example `data.actionnetwork.world`) and
point a DNS `CNAME` record at `welt-weit.github.io`. GitHub Pages from a private repository needs a
paid plan.

## Licence

The code is MIT licensed (see `LICENSE`). The data files under `projects/*/data/` are
derived from third-party sources and keep those sources' licences: each project's README
lists them, and the published pages show them under "Sources and licences".
