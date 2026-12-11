# Meridian Frame — website (3D edition)

Static website for **Meridian Frame**, Bengaluru, India: overseas business consultancy, digital advertising (films, ad clips, social media) and AI agents.

Plain HTML, CSS and JavaScript. No build step.

## What the 3D layer adds

- **3D hero** (`js/hero3d.js`, Three.js 0.160 from jsDelivr via an import map): a gold meridian globe with a tilted meridian ring and six film frames orbiting it. The frames show stills from the site's own reels and website samples (`assets/3d/`). Drag (mouse, pen or touch) to turn it 360°, with inertia and a slow auto-spin when idle; arrow keys turn it when focused, double-click or Home resets. A marker sits on Bengaluru. The globe has its own box in the hero (right column on desktop, its own band on phones), so it never covers text, links or buttons.
- **Depth on scroll and card tilt** (`js/depth.js`, `css/mf3d.css`): cards rise into place with depth as they scroll into view, tilt towards the mouse in 3D on desktop, and the hero photo moves with a light parallax.
- **Fallbacks**: without WebGL, without import-map support, or if the CDN is unreachable, the page stays exactly as before with the photo hero. With `prefers-reduced-motion` there is no auto-spin, no reveal and no tilt; the globe moves only when dragged.

## Structure

```
index.html            home page
ai-agents/            "Meridian Voice AI" page (linked from the AI Agents section)
hark*.css, hark*.js   page styles and behaviours
css/mf3d.css          3D layer styles
js/hero3d.js          3D hero (ES module)
js/depth.js           scroll depth, card tilt, hero parallax
assets/3d/            small stills used as film-frame textures
*.mp4, *.mp3, *.jpg   reels, sample calls and images
render.yaml           Render Blueprint (static site)
```

## Run locally

```
python3 -m http.server 8080
# open http://localhost:8080
```

(Open it through a local server rather than as a file, since ES modules do not load from `file://`.)

## Deploy on Render

1. In Render, choose **New → Blueprint** and pick this repository. `render.yaml` creates a static site named `meridian-frame` that publishes the repository root.
2. Or choose **New → Static Site**, pick the repository, leave the build command empty (or `echo ok`) and set the publish directory to `.`.

The enquiry form posts to Web3Forms and works on any domain.
