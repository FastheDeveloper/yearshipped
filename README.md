# yearshipped

Your year in commits, as a story you can share. **[Try it with your GitHub username](https://yearshipped.netlify.app)**, or run one command so private work counts too.

<img src="docs/demo.gif" width="270" alt="A sample story: total commits, busiest day and top projects, with two project names blacked out">

```sh
npx yearshipped ~/Projects
```

It counts your own commits on your own computer, so private and client work is included. Every project name is blacked out until you say it can be public.

## Three ways to use it

**[The website](https://yearshipped.netlify.app).** Type a GitHub username. You get your total, active days, streak and busiest day.

**The command.** Adds your top five projects, after-midnight commits and work that isn't on GitHub.

```sh
npx yearshipped ~/Projects ~/Work --email me@work.com --email me@home.com
npx yearshipped ~/Projects --show "shop,blog" --describe "acme=a fintech"
npx yearshipped ~/Projects --github ada --add-github
npx yearshipped --help
```

Each folder directly inside the one you point at counts as one project, even if it holds many repositories.

**Your AI app.** Add this to any app that takes MCP servers, then say "make my year in commits".

```json
{
  "mcpServers": {
    "yearshipped": { "command": "npx", "args": ["-y", "yearshipped@0.1.2", "mcp"] }
  }
}
```

This repository is also an [Agent Plugin](https://agent-plugins.org): the skill and the MCP server install together.

**Work on another computer?** `--add-github` also counts your public GitHub commits that aren't in the folders you gave. Commits it finds in both places count once. Private GitHub work isn't included, because that would need a sign-in.

## How it counts

- Your commits on every branch, by author date, in the time zone you made them
- Merges and stashes are left out
- The same commit in two clones or branches counts once
- Repositories inside other repositories are included
- With `--add-github`, a pull request that was squashed on GitHub can count as one extra commit if you haven't pulled it. GitHub shares at most 1,000 commits, mostly from each repository's main branch, and they don't add to your languages
- It matches your git email, plus commits under your exact name. With `--email`, only the emails you give

## Privacy

- The command stays offline unless you say yes to adding GitHub commits, or pass `--add-github`. Then it sends your username and the year to GitHub, and nothing else. Git itself is told not to open any connection.
- It reads commit dates, authors, messages (to spot duplicates) and changed-line counts.
- It never writes to your repositories, and it ignores settings inside them that would run a program.
- The totals travel inside the link, after the `#`, which browsers don't send to the website. Anyone who has the link can read them.
- In an AI app, the app sees your real project names. The story shows only the ones you approve.
- The website's username lookup calls GitHub and `github-contributions-api.jogruber.de`.
- Numbers are self-reported. A link can be edited by hand, so don't treat one as proof.

## Run it in VS Code

```sh
npm ci --ignore-scripts
npm test
npm start              # the website, at http://localhost:3000
npm run build && node dist/cli.js ~/Projects
```

`npm test` includes attacks: booby-trapped repositories, forged commits, hostile links and bad requests. Two of them say "trap proven" when your git can set the trap off. If they're skipped, they proved nothing on that machine.

## Help out

Bug reports, ideas and pull requests are welcome. [Open an issue](https://github.com/FastheDeveloper/yearshipped/issues/new/choose) to tell us what's wrong or missing, and read [CONTRIBUTING.md](CONTRIBUTING.md) before you change the code. Found a security problem? Please report it privately: see [SECURITY.md](SECURITY.md).

If you like your story, a star helps other people find this.

## Launch your own copy

1. Deploy to Netlify from GitHub. Leave the build command empty. `netlify.toml` publishes the `web` folder and sets its security headers. Don't share the address yet.
2. `npm run site -- https://your-address`, then push, so links and previews use it.
3. `npm test`, then `npm publish` with two-factor sign-in turned on for your npm account.
4. Now share the address. The page tells people to run `npx yearshipped`, so publish first: until you do, anyone could claim that name.

To release again, change the version in `package.json`, `plugin.json`, `mcp.json`, `README.md`, `web/index.html` and `src/mcp.js`. A test fails if the pins don't match.

Any static host works too, but set the headers from `src/static.js` there. On a host that runs Node, `npm start` serves the site with those headers.

## License

MIT. The Archivo typeface is under the SIL Open Font License, in `web/archivo-LICENSE.txt`.
