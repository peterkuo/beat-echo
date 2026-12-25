# Beat Echo

https://peterkuo.github.io/beat-echo/

A pocket two-thumb drum echo game for phones, tablets and desktops. Listen to a 1–2 bar syncopated groove synthesized live with WebAudio, tap it back across Kick (`D`), Snare (`F`) and Hi-Hat (`J`) pads, and inspect your millisecond timing offset (`Perfect ±25ms` / `Good ±60ms` / `Miss`) directly on the visual timeline.

## Highlights

- **3-voice WebAudio drum synthesis**: punchy Kick, crisp Snare, metallic Hi-Hat and a dynamics limiter with zero external audio files.
- **Listen → Echo → Millisecond Diagnostics**: 10 handcrafted levels progressing from straight quarters to 16th-note funk, triplet shuffle and 2-bar breaks, with early/late ms ticks on every hit.
- **Daily Groove seed**: deterministic daily pattern generated from the local calendar date (`#YYYY-MM-DD`).
- **Shareable groove links (`#r=...`)**: record your own 1-bar rhythm and pack voice + exact millisecond timing into a compact URL hash to challenge friends — nothing is uploaded.
- **Multi-touch & keyboard**: `touch-action: none` pads for simultaneous two-thumb drumming on phones, plus keyboard `D` / `F` / `J`, `Space` (start/retry) and `R` (replay).

## Page views

On the official site, [GoatCounter](https://www.goatcounter.com/help/privacy) counts online page visits under the fixed path `/beat-echo/`. The request uses a fixed title and a random cache buster. It excludes URL parameters, fragments (including `#r=...`), user input and actions. Local previews, offline launches and downloaded files skip counting.

## Updates and offline use

Browser tabs check for a new release each time you open or reload the page. An installed app keeps a separate copy. Use **? → Check for updates and install** in the installed app to upgrade it.

With the page focused, use Ctrl+S, ⌘S or **? → Download offline HTML** to save a fixed standalone HTML file that works completely offline.

For iPhone and iPad, use Safari’s Share menu and Add to Home Screen. For Android phones and tablets, open Chrome’s menu and choose Install or Add to Home screen.

## Version history

Open Help (?) and expand **Version history** while online to open or download older fixed releases with isolated local storage.

## Development

Use Node.js 22.15+ or 24+ and Git. Run from the project root.

```sh
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```

Preview locally at [http://127.0.0.1:4173/](http://127.0.0.1:4173/). All 18 localized directory names are maintained in `tools/directory-names.json`.

## Author and license

I write under the pen name TaiOne, which sounds like Taiwan. If these little tools make your day a bit easier, I hope they’ll bring Taiwan a little closer to your heart.

[MIT License](LICENSE) · [Handoff](docs/HANDOFF.md)
