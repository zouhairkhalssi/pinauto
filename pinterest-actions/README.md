# 🧶 Pinterest Crochet Scheduler — GitHub Actions

Posts your crochet patterns to Pinterest automatically, every 4 hours.
100% free. No server. No credit card. Runs on GitHub's computers.

---

## One-time setup (10 minutes)

### Step 1 — Create GitHub repo
1. Go to github.com → New repository → name it `pinterest-scheduler`
2. Upload ALL files from this zip (unzip first, drag everything in)
3. Make sure `queue/pins.json` and `uploads/README.txt` are included

### Step 2 — Add your API secrets
1. In your GitHub repo → click **Settings** (top menu)
2. Left sidebar → **Secrets and variables** → **Actions**
3. Click **New repository secret** — add these 4 secrets:

| Secret name | Where to get it |
|---|---|
| `ANTHROPIC_KEY` | console.anthropic.com/settings/keys |
| `PINTEREST_TOKEN` | developers.pinterest.com → create app → generate token (needs pins:write + boards:read) |
| `IMGBB_KEY` | api.imgbb.com → free signup |
| `BOARD_ID` | Your Pinterest board ID (from the board URL) |

### Step 3 — Enable GitHub Actions
1. Click the **Actions** tab in your repo
2. If prompted, click **"I understand my workflows, go ahead and enable them"**

---

## Adding pins (every time you want to post new images)

### You need Node.js installed on your computer
Download from nodejs.org if you don't have it (free, one-time install)

### Steps:
1. Drop your crochet images (.jpg / .png) into the `uploads/` folder on your computer
2. Open Terminal (Mac) or Command Prompt (Windows) in the project folder
3. Run:
   ```
   npm install
   node generate-pins.js
   ```
4. It asks for your Etsy URL and generates AI titles + descriptions for each image
5. Then push to GitHub:
   ```
   git add .
   git commit -m "Add new pins"
   git push
   ```

GitHub Actions will now post them automatically on schedule!

---

## Triggering manually
Don't want to wait for the next scheduled run?
- Go to your repo → **Actions** tab → **Post Pinterest Pin** → **Run workflow** → **Run workflow**

## Changing the interval
Edit `.github/workflows/post-pin.yml` and change:
```
- cron: '0 */4 * * *'   ← the 4 means every 4 hours
```
Change `4` to `6` for every 6 hours, `2` for every 2 hours, etc.

## Viewing what's been posted
Check `queue/pins.json` in your repo — each pin shows its status, Pinterest ID, and when it was posted.

---

## Troubleshooting
- **Pin failed?** Go to Actions tab → click the failed run → read the logs
- **Pinterest token expired?** Generate a new one at developers.pinterest.com → update the `PINTEREST_TOKEN` secret
- **Images not found?** Make sure you committed and pushed the images in `uploads/`
