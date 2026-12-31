# SCRAWL

**Draw on a tee, see it on you, pass it on.**

Pick a ready-made tee or start with a blank one, scribble on it with your finger, see it on your own photo, and send it to a friend who draws on top.

A solo entry for [HackTheFashion Global '26](https://hackthefashion-global-26.devpost.com/), track: **Fashion for Everyone**.

**Try it:** https://scrawl-tee.vercel.app (best on a phone, no account)

![Three phone screens: four ready-made women's tees, a tee being drawn on, and a sample tee after four turns](docs/screens.jpg)

## What it does

- **Pick or draw.** Eight ready-made designs, four on a fitted women's tee and four on a loose men's tee, or a blank one. Six marker colours, three sizes, an eraser, undo and redo. The ink sinks into the folds of the cloth. Your drawing is still there after a reload.
- **Put it on.** The camera shows your tee see-through, so you can line up with it. Take a photo with a 3 or 10 second timer, or pick one. The [Clothsy AI Virtual Try-On API](https://clothsyai.fabricvton.com/docs/api/) makes a picture of you wearing your tee, marked "AI-generated". Live try-ons need an access code. One had worked on the live site by 31 December 2026.
- **Pass it on.** Send a link. On your friend's phone the tee draws itself again, then they draw on top and send it on. Small tees show how it looked after each turn.
- **Sticker mode.** Without an access code, or when a try-on fails, the tee lies on your photo and you drag it into place. It is marked "Sticker, not a try-on". Without a code, your photo never leaves your device unless you share the picture yourself.
- **Keep the picture.** Share it from a phone or save it on a computer. A sticker picture keeps its mark.

## How it works

```mermaid
flowchart LR
  subgraph Phone["Your browser"]
    D["Drawing"] --> P["Picture of the drawn tee"]
    F["Your photo"]
    K["Sticker mode"]
  end
  subgraph Server["Next.js on Vercel"]
    A["Checks consent, access code<br/>and try-on limit"]
  end
  P --> K
  F --> K
  P --> A
  F -->|"only after consent"| A
  A <--> C["Clothsy API"]
  A <-->|"count and IDs only"| R["Upstash Redis"]
  A -->|"result, unchanged"| Phone
  D -->|"link, after the #"| N["Friend's browser"]
```

**The try-on.** The server holds the Clothsy key and uses the official `clothsy-ai` SDK. It uploads the photo and the tee, then starts the try-on with `consent: true` and an idempotency key, so a repeated request does not cost a second credit. The browser asks every three seconds and offers a way out after one minute. The result is passed on byte for byte, because the hidden AI label is inside the file.

**The relay.** Each turn is thinned to the points that shape its lines and packed as text. All turns travel in the part of the link after the `#`, which browsers do not send to a server. A check sum at the end shows when a chat app has cut the link short. A sample tee with four turns makes a link of about 770 characters.

## Run it locally

You need Node.js 22 or later.

```bash
git clone https://github.com/TotoLinDev/scrawl.git
cd scrawl
npm ci
npm run dev
```

Open http://localhost:3000. Drawing, sticker mode and links work without any settings. Browsers allow the camera on `localhost` or over HTTPS, so use a deployed address to test on a phone.

### Turn on real try-ons

Copy `.env.example` to `.env.local` and fill in all five values. If one is missing, try-ons stay off.

| Variable | What it is |
| --- | --- |
| `CLOTHSY_API_KEY` | Your Clothsy key. Each successful try-on uses one credit |
| `ACCESS_CODE` | What visitors type in before a try-on, 8 characters or more. A signed cookie remembers it for a day |
| `LIVE_TRYON_LIMIT` | How many try-ons all visitors can make in total |
| `KV_REST_API_URL` | Address of an Upstash Redis database, which keeps the count |
| `KV_REST_API_TOKEN` | Token for that database |

These values stay on the server. Never add the `NEXT_PUBLIC_` prefix, and never commit `.env.local`.

### Test it

```bash
npx playwright install chromium   # once
npm test
```

The tests build the app and run it against stand-ins for Clothsy and Upstash, so they use no credits. They cover two phone sizes, desktop, the server, and accessibility checks with axe. All 231 passed on 31 December 2026.

To use a browser that is already installed, set `CHROMIUM_PATH` to it instead. `npm run preview-page` packs the app into one HTML file, `preview.html`, without try-ons.

## Where things are

| Path | What it holds |
| --- | --- |
| `src/lib/pen.ts` | Colours, sizes, and how a stroke becomes a marker line |
| `src/lib/drawing.ts` | The strokes, undo and redo, kept in this browser |
| `src/lib/designs.ts`, `src/lib/cut.ts` | The ready-made designs and the two cuts. `scripts/designs.mjs` makes the designs |
| `src/lib/pack.ts` | A tee as short text for a link, and back |
| `src/lib/finish.ts` | One picture of the tee with the drawing in its folds |
| `src/lib/sticker.ts`, `src/lib/keep.ts` | The sticker picture, and sharing or saving a picture |
| `src/lib/live.ts`, `src/lib/tryon.ts` | The try-on, browser side and server side |
| `src/screens/` | One file for each part of the journey |
| `src/app/api/` | The server routes |
| `tests/fake-*.ts` | The stand-ins for Clothsy and Upstash |

## Privacy

- Try-ons are for adults, with a photo of themselves. The app asks for both confirmations, and the server refuses requests without them.
- SCRAWL does not store photos or drawings on a server. Redis holds the try-on count, and two IDs per try-on for one day.
- For a try-on, Clothsy receives your photo and your tee. Its [terms](https://clothsyai.fabricvton.com/tos), read on 30 December 2026, say it keeps the photo, tee and result for 90 days and may train its AI with them.
- Links never include your photo. Placing the sticker happens on your device.

## Known limits

- A try-on can change details of a drawing, and SCRAWL does not check for that yet. In one test with the Clothsy API, a small spiral of thin lines nearly filled in.
- A try-on does not show whether a size fits.
- One white tee in two cuts. The women's cut has not been through a real try-on yet.
- The app is in English only.
- The more people draw, the longer the link gets. Some chat apps may cut it short, and this has not been tested on real phones yet.

## Built during the hackathon

The first version went live on 30 December 2026. [CHANGELOG.md](CHANGELOG.md) lists what changed on which day.

## Author

LIN WANZHOU ([@TotoLinDev](https://github.com/TotoLinDev)) chose the idea, set the direction and tested the app. The code and the eight ready-made designs were made with Claude, an AI coding assistant. Every try-on picture is AI-generated.

## Credits and licence

- Blank tee: [photo by mockupbee on Unsplash](https://unsplash.com/photos/a-white-shirt-on-a-white-background-4rUYuwJ2vGw), Unsplash License. Cut out with `scripts/cut-tee.py`; the women's cut is the same photo, reshaped with `scripts/fit-tee.py`
- Lettering: Bagel Fat One and Onest, SIL Open Font License 1.1
- Code and ready-made designs: [MIT](LICENSE)
- Everything else and its licences: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)
