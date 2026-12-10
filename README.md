# Bike Shop Mentor

A symptom-to-diagnosis helper for the school bike shop. Pick a symptom, answer yes/no questions, and get the likely
cause with safety warnings, repair type, tools, time estimate, and the matching BBB4 section.

Static site: plain HTML/CSS/JS, no server and no build step for the front end.

## Repo layout
| Path | What it is |
|---|---|
| `data/BikeShop_Database.xlsx` | **Source of truth.** Edit this workbook. |
| `data/mentor-data.json` | Generated from the workbook. Do not edit by hand. |
| `tools/build_data.py` | Workbook -> JSON, plus a data-quality report |
| `tools/test_engine.js` | Checks every decision path ends in a diagnosis (no loops / dead ends) |
| `index.html`, `css/`, `js/` | The app |
| `.github/workflows/pages.yml` | Rebuilds the data and publishes to GitHub Pages on every push to `main` |

## Updating the content
1. Edit `data/BikeShop_Database.xlsx` (keep sheet names and column headers).
2. `pip install pandas openpyxl` then `python tools/build_data.py` and `node tools/test_engine.js`.
3. Commit and push. The workflow republishes automatically.

Preview locally: `python -m http.server` then open http://localhost:8000 (opening index.html by double-click will not work, because the app loads a JSON file).

## Publish on GitHub Pages
1. Push this repo to GitHub (branch `main`).
2. **Settings > Pages > Build and deployment > Source: GitHub Actions**.
3. After the first run, the site is at `https://<your-account>.github.io/<repo-name>/`.

Note: a GitHub Pages site is publicly reachable even when the repo is private (private-repo Pages needs a paid plan
and is still public unless on Enterprise Cloud). Don't put anything in the workbook you would not want public.

## Embed in SharePoint
1. A SharePoint admin allows the domain: **Site settings > HTML Field Security** (site collection), add `<your-account>.github.io`.
   (Tenant admins can also manage this in the SharePoint admin center.)
2. Edit the page, add the **Embed** web part, choose **Embed code**, and paste:
   ```html
   <iframe src="https://<your-account>.github.io/<repo-name>/" width="100%" height="900"
           style="border:0" title="Bike Shop Mentor" loading="lazy"></iframe>
   ```
3. Put the Embed web part in a **full-width section** (or a one-column section) and adjust `height` to taste.

## Things to review in the data
`python tools/build_data.py` lists mismatches between `Decision_Tree_Logic` and `Symptoms_Diagnosis_Map`. The app walks the
decision tree; the map is only used for the "Other possible causes" list.
The first question of many symptoms (e.g. "Which brake is affected?") has no tree rows, so it appears under
"Other things worth checking" rather than as a yes/no step. `TimeEstimate` is shown as minutes.
