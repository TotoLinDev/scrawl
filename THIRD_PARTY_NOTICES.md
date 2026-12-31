# Third-party notices

The [MIT licence](LICENSE) covers the code and the eight ready-made designs. It does not cover what is listed here, which keeps its own licence.

## In this repository

| What | Where | From | Licence |
| --- | --- | --- | --- |
| Photo of a white tee, cut out and reshaped | `src/assets/tee.avif`, `src/assets/tee-fitted.avif`, `tests/fixtures/tee.jpg`, and seen in `docs/screens.jpg` | [mockupbee on Unsplash](https://unsplash.com/photos/a-white-shirt-on-a-white-background-4rUYuwJ2vGw) | [Unsplash License](https://unsplash.com/license) |
| Next.js project setup and `AGENTS.md` | the configuration files | [Next.js](https://github.com/vercel/next.js), made by `create-next-app` and `next dev` | MIT |

`tests/fixtures/phone-photo.jpg` and `tests/fixtures/result.jpg` are plain shapes drawn for the tests. They show no real person.

## Fetched by `npm ci`

Nothing below is copied into this repository. Each package brings its own licence text in `node_modules`, and `package-lock.json` names every version.

What the site uses:

| Package | Licence |
| --- | --- |
| `next` | MIT |
| `react`, `react-dom` | MIT |
| `clothsy-ai` | MIT, copyright 2026 Clothsy AI |
| `@fontsource/bagel-fat-one` | SIL Open Font License 1.1, copyright 2022 The Bagel Fat Project Authors |
| `@fontsource-variable/onest` | SIL Open Font License 1.1, copyright 2021 The Onest Project Authors |

What only development and the tests use:

| Package | Licence |
| --- | --- |
| `typescript`, `@playwright/test` | Apache-2.0 |
| `@axe-core/playwright` | MPL-2.0 |
| `eslint`, `eslint-config-next`, `esbuild`, `@types/*` | MIT |

Packages that these bring along are under MIT, ISC, BSD, 0BSD, Apache-2.0, BlueOak-1.0.0, MPL-2.0, CC0-1.0 or CC-BY-4.0 (`caniuse-lite`). Next.js can also install `sharp`, whose image library `libvips` is under LGPL-3.0-or-later.

## Services

Try-ons use the [Clothsy API](https://clothsyai.fabricvton.com/docs/api/) under [its terms](https://clothsyai.fabricvton.com/tos). The try-on count is kept in Upstash Redis.
