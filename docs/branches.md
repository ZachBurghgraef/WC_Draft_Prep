# Branches: `dev` and `main`

New work lands on `dev`, gets tried there, then goes to `main`.

| Branch | Site | What it holds |
| --- | --- | --- |
| `main` | <https://wc-draft-league.vercel.app> | What the league uses |
| `dev` | <https://wc-draft-league-git-dev-zb-urg.vercel.app> | Finished work waiting to be tried |
| anything else | a preview URL on its pull request | One change in progress |

Vercel rebuilds each site when its branch changes. The `dev` site and the previews need a
sign-in to Zach's Vercel account.

## Moving work along

1. Branch from `dev` and open the pull request against `dev`. A pull request that builds on
   another open one can target that one's branch.
2. When CI passes and Zach says go, merge it into `dev`.
3. Try it on the `dev` site.
4. When Zach is happy with `dev`, open a pull request from `dev` to `main`. Merge it with a
   **merge commit**, not a squash, or the two branches stop sharing history and later merges
   conflict. Never delete `dev`.

For an urgent fix, branch from `main`, merge it there, then merge `main` into `dev`.

## What `dev` doesn't separate

- **League data is shared.** The `dev` site talks to the same API as the live site, so an invite
  made or a name linked on `dev` is real.
- **Only the website is previewed.** Changes to `services/` or `deploy/` don't show up on the
  `dev` site; the API and **Battle Server** run on the VM and are deployed by hand. Try those
  locally (`README.md`). A website change that needs a new API endpoint won't work on `dev`
  until the API is deployed.

## Set-up behind it

- In Vercel, `WCD_API_URL` and `DISCORD_CLIENT_ID` are set for the `dev` branch's previews.
- Discord sign-in on `dev` needs
  `https://wc-draft-league-git-dev-zb-urg.vercel.app/auth/discord/callback` in the Discord
  application's redirect URLs.
- CI runs on every pull request and on pushes to `main` and `dev`.
