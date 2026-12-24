# AK portfolio

Two sites in one: a 3D "AK" building you scroll through, and a Persona 3 style version reached through the moon in the night sky (click the lamp to turn the lights off).

    npm install
    npm run dev      # local preview
    npm run build    # production build in dist/

## Make it yours

Edit `src/content.js`. Both versions read from it.
The resume button on the Contact screen downloads `public/resume.pdf` (the phone number has been taken out of that copy). Replace the file to update it.

## Your own music

Put audio files in `public/music/` and list them under `records` in `src/content.js`, using `src` instead of `tune`.
Only publish music you have the rights to.

## Things to click

The cat (stroke it, too), record player, speaker, coffee machine, lamp, heart sign, arcade buttons, and the paper plane outside.
The lamp turns day into night. The moon that rises is the way into the Persona version.
Each one makes a small movement the first time it comes into view, and on hover, until it has been clicked.
Their behaviour is in `src/ak/eggs.js`; sounds and the built-in songs are in `src/ak/sound.js`.

## Where things are

| Path | What it is |
| --- | --- |
| `src/content.js` | All text and links |
| `src/ak/building.js` | The 3D model, piece by piece |
| `src/ak/world.js` | Camera path (`STOPS`, `buildPath`) and rendering |
| `src/ak/toon.js` | Flat colours and ink outlines |
| `src/ak/visitors.js` | The paper plane |
| `src/ak/panels.jsx` | What each screen shows |
| `src/ak/demos.jsx` | The playable project demos on the arcade screen |
| `src/DarkHour.jsx` | The switch between the two versions |
| `src/persona/` | The Persona version, adapted from the "persona by fruitymimi" template |

`/text` shows everything on one plain page. It is also what visitors get if their browser cannot run 3D.

## Deploying

Every push to `main` builds the site and puts it on GitHub Pages (`.github/workflows/deploy.yml`).
This needs one setting in the repository, once: Settings > Pages > Source > GitHub Actions.
It also works on Vercel as is.

## Link preview

Shared links show `public/preview.jpg` with your name and role from `src/content.js`.
Previews need the site's full address. GitHub Pages and Vercel supply it; on any other host, set `SITE_URL` (for example `https://example.com`) when building.

## Credits

The Persona template is by fruitymimi. Persona 3 Reload characters and artwork belong to ATLUS / SEGA.

The cat's meow is "Cat Meow 8" by sound_garage.
