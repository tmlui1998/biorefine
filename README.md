# Biorefine | Biodiesel Process Simulator

Interactive educational dashboard based on Zhang et al. (2003), Process II. Includes a reaction overview and three dynamic simulation stages (start-up, operation, and maintenance shutdown), with stream-level chemical mass flows and ten independently computed maintenance scenarios.

## GitHub Pages deployment

1. Extract this archive and upload **its contents** to the root of a GitHub repository, including `index.html`, `app.js`, both CSS files, `.nojekyll`, and the entire `data/` directory.
2. In the repository, open Settings → Pages.
3. Under Build and deployment, choose Deploy from a branch, select `main` and `/ (root)`, then Save.
4. Open the published URL displayed in the Pages settings when deployment finishes.

The site uses only static files and relative URL paths, so it works in a GitHub Pages project subdirectory without a server or Python installation.

## Local preview

Run `python -m http.server 8000` in the extracted directory and open `http://localhost:8000/`. All precomputed simulation results are included. No API key is required. This is an educational playback dashboard, not a live process control system.
