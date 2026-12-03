# habitica-readme

A GitHub Action that puts your [Habitica](https://habitica.com) avatar and a few
stats into your GitHub profile README.

## Usage

1. In Habitica open **Settings → Site Data → API** and copy your **User ID** and **API Token**.
2. In your profile repository (`<username>/<username>`) add them as secrets:
   `HABITICA_USER_ID` and `HABITICA_TOKEN`.
3. Add these markers to your `README.md` where the block should appear:

   ```md
   <!-- HABITICA:START -->
   <!-- HABITICA:END -->
   ```

4. Create `.github/workflows/habitica.yml`:

   ```yaml
   name: Habitica Readme

   on:
     workflow_dispatch:
     schedule:
       - cron: "0 */2 * * *"

   jobs:
     update-readme:
       runs-on: ubuntu-latest
       permissions:
         contents: write
       steps:
         - uses: actions/checkout@v6
         - uses: oleksandryalovyi/habitica-readme@v1
           with:
             HABITICA_USER_ID: ${{ secrets.HABITICA_USER_ID }}
             HABITICA_TOKEN: ${{ secrets.HABITICA_TOKEN }}
   ```

## How the avatar works

Habitica has no working avatar-image endpoint, so the action reads your equipped gear and
appearance from `GET /api/v3/user`, stacks the matching sprites from Habitica's public asset
storage in the same order the website does, and saves a self-contained SVG (sprites embedded)
to `AVATAR_PATH`. The README then references that file, so it is committed together with the
README and only changes when your avatar does.

## Inputs

| Input | Default | Description |
| --- | --- | --- |
| `HABITICA_USER_ID` | required | Habitica User ID |
| `HABITICA_TOKEN` | required | Habitica API token |
| `GITHUB_TOKEN` | `github.token` | Token used to push |
| `README_PATH` | `./README.md` | File to update |
| `STATS` | `today,streak,perfect,level` | Stats to show, in this order (see below). Empty for none |
| `SHOW_AVATAR` | `true` | Render your avatar |
| `AVATAR_SIZE` | `140` | Avatar width in px |
| `AVATAR_PATH` | `./habitica-avatar.svg` | Where the generated avatar SVG is saved and committed |
| `AVATAR_BACKGROUND` | `false` | Draw your equipped background |
| `AVATAR_PET_MOUNT` | `true` | Draw your current pet and mount |
| `COMMIT_MESSAGE` | `chore: update habitica stats in README` | Commit message |
| `COMMITTER_NAME` | workflow actor | Commit author name |
| `COMMITTER_EMAIL` | actor noreply email | Commit author email |

## Stats

Pick and order them with `STATS`, for example `STATS: "today,streak,level,days"`:

| Name | Example | Source |
| --- | --- | --- |
| `today` | 🎯 Today: **7** of **9** dailies done | dailies due today |
| `streak` | 🔥 Best daily streak: **42 days** | highest streak among your dailies |
| `perfect` | 🏆 Perfect days: **31** | `achievements.perfect` |
| `level` | ⚔️ Level **28** Warrior | level, plus class once you have picked one |
| `days` | 📅 Playing for **812 days** | account creation date |
| `checkins` | ✅ Check-ins: **190** | `loginIncentives` |
| `pets` | 🐾 Pets collected: **54** | `items.pets` |
| `mounts` | 🐴 Mounts collected: **31** | `items.mounts` |

Only numbers that Habitica itself maintains are used. Habitica keeps no full history of
completed tasks (it returns just the 30 latest completed to-dos and compresses old Daily
history), so "tasks completed this week/month" is not offered.

## Good to know

- **API usage.** Each run makes 2 requests (`/user` and, for `today`/`streak`, your dailies), 2 s
  apart, far below Habitica's limit of 30 requests per minute. Don't schedule it more often
  than every few hours.
- **Privacy.** Your API token is only used during the run and is never stored; keep it in a secret.
- **Art.** Avatar sprites come from Habitica's public asset storage and are licensed
  [CC BY-NC-SA 3.0](https://github.com/HabitRPG/habitica/blob/develop/LICENSE) by HabitRPG, Inc.
  The generated SVG carries that notice; use it for non-commercial purposes only.
- This is an unofficial, third-party tool and is not affiliated with Habitica.

## Development

```bash
npm install
npm test        # unit tests
npm run build   # bundles src/ into dist/ — commit dist/ with your changes
```

Set `TEST_MODE=1` to write the README without committing.

## License

ISC
