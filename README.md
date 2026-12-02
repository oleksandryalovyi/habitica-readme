# habitica-readme

A GitHub Action that puts your [Habitica](https://habitica.com) avatar and
completed-task stats into your GitHub profile README.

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
| `SHOW_STATS` | `true` | Render completed-task counts |
| `SHOW_AVATAR` | `true` | Render your avatar |
| `AVATAR_SIZE` | `140` | Avatar width in px |
| `AVATAR_PATH` | `./habitica-avatar.svg` | Where the generated avatar SVG is saved and committed |
| `AVATAR_BACKGROUND` | `false` | Draw your equipped background |
| `AVATAR_PET_MOUNT` | `false` | Draw your current pet and mount |
| `COMMIT_MESSAGE` | `chore: update habitica stats in README` | Commit message |
| `COMMITTER_NAME` | workflow actor | Commit author name |
| `COMMITTER_EMAIL` | actor noreply email | Commit author email |

## Development

```bash
npm install
npm run build   # bundles index.js into dist/ — commit dist/ with your changes
```

Set `TEST_MODE=1` to write the README without committing.

## License

ISC
