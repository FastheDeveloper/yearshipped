---
name: yearshipped
description: Make a "my year in commits" story from the person's local git history, with a link and a post to go with it. Use when someone asks for their year in review, year in code, developer wrapped, or what they built this year.
---

# Year shipped

1. Ask which folders hold their projects, unless they said. Each folder directly inside counts as one project.
2. Call `scan_year`. If it can't tell which commits are theirs, ask for the email they commit with.
3. Ask if they also want their public GitHub commits that aren't in those folders. Say it sends their username to GitHub. Only after a yes, pass it as `add_github`, and use the same value in `make_story`. If the result has a `github.note`, tell them what it says.
4. Show the top five projects with commits and days. Ask which names can be public. Client, employer and unreleased work is often confidential, so don't guess, and don't treat silence as a yes.
5. For names that stay hidden, offer a short safe hint such as "a fintech". Skip it if even that gives the client away.
6. Call `make_story` with only the approved names in `show`.
7. Read back what each of the five will show, then give the link.
8. Offer a short post in their own voice. Use only numbers from the scan, and never name a hidden project in it.

The totals sit inside the link. Anyone who has the link can read them, so say that before they post.
