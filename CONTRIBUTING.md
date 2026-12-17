# Contributing

Thanks for helping. Small fixes are welcome as they are. For anything bigger, open an issue first so we can agree on the idea before you spend time on it.

## Set up

You need Node 20 or newer, and git.

```sh
npm ci --ignore-scripts
npm test                                  # builds, then runs every test
npm start                                 # the website, at http://localhost:3000
npm run build && node dist/cli.js ~/Projects
```

`npm start` reads the `web` files once, so restart it after changing one.

## Where things are

| Path | What it does |
|---|---|
| `src/scan.js` | Finds repositories and counts commits |
| `src/git.js` | The only place git is run, with its safety settings |
| `src/github.js` | The only place the command goes online, and only when asked |
| `src/story.js` | Builds the story and link, and hides names |
| `src/mcp.js` | The tools for AI apps |
| `web/data.js` | Checks every field of a link, and looks up a username |
| `web/story.js`, `contours.js`, `sound.js` | Story player, background and beat |

## Rules that keep people safe

People run this on private and client work, so a change that breaks one of these won't be merged.

1. **Project names stay hidden until the person picks them.** Never put a hidden name in a link, a log or an error on the website.
2. **Links are written by strangers.** Check every field in `web/data.js`, and show it with `textContent`, never `innerHTML`.
3. **The command stays offline unless the person asks for GitHub commits.** It sends GitHub a username and a year, and nothing else.
4. **It never writes to a scanned repository.** Run git only through `src/git.js`.
5. **The content policy stays strict.** No outside scripts and no `unsafe-inline`.
6. **No runtime dependencies.** `dependencies` in `package.json` stays empty.

## Pull requests

- Keep each one to a single change, and say what it does for the person using it.
- Add a test. For a security fix, the test should fail without the fix.
- If you changed the page, try it on a phone as well, and with the keyboard.
- Use made-up names and emails in tests and screenshots, never real clients or people.
- Write text on the page plainly: short, friendly, sentence case.
