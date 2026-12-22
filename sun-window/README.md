# Sun window

A Gothic hall whose stained glass is lit by the real sun and moon, for wherever you are, right now. Leave it full screen on a spare monitor, a wall tablet or a TV.

![Sunset through the rose window](docs/sunset.jpg)

The rose window faces west, as it does in many cathedrals. So in the northern hemisphere the sun rises behind you, crosses the windows on the left through the day, and sets through the rose. In the southern hemisphere it crosses on the right. After dark the candles are lit and the moon takes over, as bright as its phase.

## Run it

```bash
npm install
```

```bash
npm run dev
```

`npm run build` writes plain static files to `dist/`. Serve them from any path; opening `index.html` straight from disk will not work, because browsers block the model from loading that way.

## Using it

- It starts in the city your time zone is named after. **Place and settings** has 467 places, takes any latitude and longitude, and can use your location. Everything is worked out in the browser; your place is not sent anywhere.
- Drag along the day curve to see any hour of today. **Play the day** runs 24 hours in a minute.
- The controls fade after a few seconds. The clock can fade with them.
- In full screen it asks the browser to keep the display on.
- Add `?at=2026-06-21T18:40:00Z` to hold a moment, or `?webgl` to use WebGL 2 instead of WebGPU.

Weather is not included: it is always a clear day.

## How it works

| File | |
|---|---|
| `src/astro.js` | Sun and moon positions, sunrise and sunset, local days. `npm test` checks them against PyEphem |
| `src/sky.js` | Turns those into light: strength, colour, and how brightly each wall's glass glows |
| `src/scene.js` | The hall, the sunbeam, the shafts in the air and the picture |
| `src/hall/` | The hall's stone, glass, light shafts and dust |
| `src/places.js` | Written by `npm run places` from the IANA time zone table |

## Credits

The hall, its glass and its light shafts come from [stained-glass-game-vfx](https://github.com/iamtechartist/stained-glass-game-vfx) by Techartist, MIT licensed (`src/hall/LICENSE`). Changed here: the light can come from any direction, through either side wall or either end; only the beam takes the glass's colours; inside-out walls in the model are turned round; and a moulding that crossed the rose is cut away. The stone texture is "Dark Rock" from [Poly Haven](https://polyhaven.com/a/dark_rock) (CC0). The typeface is Grenze (SIL Open Font License).
