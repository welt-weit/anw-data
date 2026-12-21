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
