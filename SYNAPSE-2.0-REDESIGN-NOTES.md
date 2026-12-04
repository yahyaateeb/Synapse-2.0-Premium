# SYNAPSE 2.0 UI refresh

This build is based on the supplied GPT prototype ZIP. It keeps the existing Express,
EJS, Mongoose, Passport, Multer and Cloudinary application structure.

## UI files refreshed
- `src/views/home.ejs` — premium hybrid dashboard
- `src/views/partials/navbar.ejs` — responsive navigation and QR ID trigger
- `src/views/layout/boilerplate.ejs` — shared layout, fonts, favicon and theme boot
- `src/public/stylesheets/app.css` — burgundy light/dark design system and responsive styling
- `src/public/javascript/theme.js` — persisted light/dark theme behavior
- `src/public/brand/synapse-mark.svg` — custom connected-node S monogram
- `src/public/favicon.svg` — matching SVG favicon

## Important
- Existing route/controller/model files have not been intentionally changed by this UI pass.
- Community feed actions (posts, likes, comments, follows) are not implemented by this visual refresh.
- Verify local login, student QR, notes/PYQ browsing and uploads before deployment.
- Configure secrets only in your local `.env` / Vercel environment variables. Never commit `.env`.

## Visual refinement pass
- Corrected the desktop navigation so the mobile collapse menu is hidden above the XL breakpoint; the duplicate vertical navigation should no longer appear on desktop.
- Refined the header spacing and responsive navigation behavior.
- Replaced the previous S icon with a custom geometric connected-node monogram and updated the wordmark.
- Switched the UI type system to Outfit + Space Grotesk, retaining Playfair Display only for editorial accents.
- Added glossy graphite surfaces, subtle burgundy reflections, glass highlights and layered shadows to dark mode.
- Kept existing Express/EJS routes, models, controllers and dependencies unchanged in this refinement.
