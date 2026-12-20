# Rainline

An open-world 3D driving game set in a rainy neon city at night. It plays in the browser on a computer or a phone, with nothing to install.

**Play it: https://ricezeng.github.io/rainline/**

[![A red sports car on a wet neon street at night](preview.jpg)](https://ricezeng.github.io/rainline/)

## In the game

- **Six quests:** deliver a parcel, carry noodles and a fish tank, skim past traffic, fly over the long bridge, and drive sideways. Stop in an orange light to start one, or pick it from the Quests list. Each has three stars and a special paint.
- **A race:** once round the river against Juno, Brick and Vesper. They get faster as you win.
- **A timed lap:** 4 km through all three districts, against a ghost car of your own best lap.
- **Four cars:** you start with the Riptide and unlock the Moth, the Anvil and the Static with points. Each one drives differently.
- **Seventeen paints:** ten are free, and seven that change colour are earned.
- **Three districts:** Lantern Row, The Spires and The Docks, with two bridges between them.
- **Weather:** changing, drizzle, downpour, storm, or just after the rain. There is a movie tour too.

## Points

| How | Points |
|---|---|
| Slides | The faster, wider and longer, the more |
| Passing another car closely at speed | 150 |
| Finishing a quest | 1,000 the first time, 250 after that, and 500 for each extra star |
| The river race | 2,000, 1,200, 700 or 300, by place |

The Moth costs 3,000 points, the Anvil 6,000 and the Static 12,000.

## Saving and records

The game saves by itself in your browser, on your device. There is no account and no server, so nobody else can see your progress, and clearing your browsing data removes it. Safari also [removes a site's saved data](https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/) after seven days of use without a visit, so keep a save link if you play there.

- **Save** in the menu gives you a link that holds your whole save. Open it on another device to carry on there. Loading a save keeps the best of both, so nothing is lost.
- **Records** shows your best laps, races and slides next to the game's own drivers. **Send a challenge** gives you a link that puts your result on a friend's board.

The boards are for fun: someone who knows how could write a false result into a link.

## Keys

| Key | What it does |
|---|---|
| W A S D or arrows | Drive and steer |
| Space | Handbrake, starts a slide |
| Q | Quests |
| C, or 1 to 4 | Change the camera: behind, hood, inside, movie |
| B | Look back |
| R | Back on the road |
| N | Next weather |
| T | Movie tour |
| M | Sound on or off |
| L | Lights on or off |
| F | Show frames per second |
| Esc or P | Pause |

A phone shows its own steering strip and pedals. A game controller works too: triggers for go and brake, left stick to steer, A for the handbrake.

## Run it on your own computer

Browsers won't load the game straight from a file, so start a small local server in this folder:

```
python3 -m http.server 8000
```

Then open http://localhost:8000.

## What's in here

| Path | What it is |
|---|---|
| `index.html`, `style.css` | The page, the menus and the on-screen controls |
| `src/` | The game: city, driving, weather, traffic, people, cameras and sound |
| `src/quests.js` | The quests: places, time limits and star goals |
| `src/events.js`, `src/rivals.js` | Runs quests and races, and the three drivers |
| `src/save.js`, `src/panels.js` | Points, prices, saving and records, and the screens for them |
| `cars/` | The car models, built with Blender scripts and packed as JavaScript |
| `preview.jpg`, `icon.png` | The picture shown when the link is shared, and the tab icon |

To change how hard a quest is, edit its `time` and `goal` in `src/quests.js`. To change what a car costs, edit `PRICE` in `src/save.js`.

There is no build step. Any change pushed to `main` goes live on GitHub Pages within about 10 minutes.

## Credits

3D drawing uses [three.js](https://threejs.org) (MIT licence), loaded from jsDelivr. The cars, city, signs and sound are all made with code.
