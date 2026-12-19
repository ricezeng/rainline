# Rainline

An open-world 3D driving game set in a rainy neon city at night. It plays in the browser on a computer or a phone, with nothing to install.

**Play it: https://ricezeng.github.io/rainline/**

[![A red sports car on a wet neon street at night](preview.jpg)](https://ricezeng.github.io/rainline/)

## In the game

- **Four cars:** Riptide, Moth, Anvil and Static. Each one drives differently and comes in ten colours.
- **Three districts:** Lantern Row, The Spires and The Docks, with a long bridge to drive over.
- **Things to do:** slide for drift points, race the timed lap, or sit back for the movie tour.
- **Weather:** changing, drizzle, downpour, storm, or just after the rain.

## Keys

| Key | What it does |
|---|---|
| W A S D or arrows | Drive and steer |
| Space | Handbrake, starts a slide |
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
| `index.html`, `style.css` | The page, the menu and the on-screen controls |
| `src/` | The game: city, driving, weather, traffic, people, cameras and sound |
| `cars/` | The car models, built with Blender scripts and packed as JavaScript |
| `preview.jpg`, `icon.png` | The picture shown when the link is shared, and the tab icon |

There is no build step. Any change pushed to `main` goes live on GitHub Pages within about 10 minutes.

## Credits

3D drawing uses [three.js](https://threejs.org) (MIT licence), loaded from jsDelivr. The cars, city, signs and sound are all made with code.
