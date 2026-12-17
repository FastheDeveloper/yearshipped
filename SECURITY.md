# Security

Yearshipped reads people's private git history, so security reports matter here.

## Report a problem

Please don't open a public issue. Use [private reporting on GitHub](https://github.com/FastheDeveloper/yearshipped/security/advisories/new) and include:

- what someone could do with it
- the steps, or a small example repository or link
- your version (`npm ls yearshipped`, or the number after the `@`), system and git version

This is a small project run in spare time, so there's no bounty. You'll be credited in the fix unless you'd rather not be.

## What counts

- A scanned repository that makes the command run a program, go online or write a file
- A hidden project name that ends up in a link, or on the website
- A story link that runs code, or loads something from another site
- The command sending anything other than a username and year to GitHub, or sending that without being asked

Numbers in a story are self-reported and a link can be edited by hand. That's expected, not a security problem.

## Versions

Fixes go into the latest version on npm.
