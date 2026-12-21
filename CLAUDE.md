# anw-data

See README.md for the layout. Each project runs on its own; a project never imports from
another project. Code moves to `shared/` when a second project needs it, not before.

- **Reuse, and add no dependency that isn't needed.** Use what the platform, the browser, the
  standard library or an installed package already does before adding one.
- **Maps** are MapLibre with OpenFreeMap tiles. Web apps are React + TypeScript + Vite with Chakra UI v3 and
  Chakra Charts (as the platform), spaced
  on a 4/8/16/32 scale, light and dark, with panels embeddable on their own (`?view=`).
- **Datasets** are JSON: `{"rows": [...], "meta": [...]}`. `meta` names the inputs and carries
  the script that built the file, so any published number can be traced and rerun.
- **Pipelines** cache downloads in the project's gitignored `raw/` and publish to `data/`,
  which the web build ships as is.
- **Licences:** every source is listed with its licence in the project README before its data
  is committed. No non-commercial, no-redistribution or unstated-licence data. Share-alike
  sources (ODbL, CC BY-SA) propagate to combined data.
- **Requests** never carry an email address or a person's name (User-Agent, URL, payload).
- **Claims:** a forecast is shown only if a hold-out test beats the long-run mean.
- **Secrets** come from the environment, never from the repo.
