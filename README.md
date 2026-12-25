# NEON COAST

A small open-world 3D game built with Python and Panda3D.

## Important: where this project runs

This is a **desktop 3D game**, not a browser-based website. Run it on your Mac or PC with Python and Panda3D installed.

**Vercel cannot host this Panda3D desktop window as a playable web game.** You can store the source code on GitHub, but deploying this repository to Vercel will not turn it into a browser game. A browser version would need to be rebuilt using a web 3D framework such as Three.js or Babylon.js.

## Requirements

- Python 3.10 or newer
- Panda3D
- macOS, Windows, or Linux with a graphical desktop

## Run on macOS

Open Terminal in this project folder and run:

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
pip install -r requirements.txt
python neon_coast.py
```

If `python3` is unavailable, install Python from https://www.python.org/downloads/.

## Controls

| Key | Action |
|---|---|
| W / S | Move forward / backward; accelerate / reverse in the car |
| A / D | Turn |
| Shift | Sprint on foot |
| F | Enter or exit the orange car |
| Space | Fire |
| R | Restart |
| Esc | Quit |

## Upload to GitHub

1. Extract `NEON_COAST_GitHub.zip` on your computer.
2. Open https://github.com/new and create a repository.
3. Open the extracted `neon_coast_github` folder.
4. Upload `neon_coast.py`, `requirements.txt`, `README.md`, and `.gitignore` to the repository root (not the ZIP file itself).
5. Commit the files.

You can also use Git from Terminal:

```bash
git init
git add .
git commit -m "Add Neon Coast game"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/YOUR-REPOSITORY.git
git push -u origin main
```

Replace the example GitHub URL with your repository URL.

## Deploying

GitHub is the source-code host. Vercel is intended for web applications and serverless functions; it does not run this interactive Panda3D desktop game as a browser experience. To make it playable on a website, the game needs a separate browser-based implementation.
