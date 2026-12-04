# Synapse 2.0

**Digital Student Information Management System**

Synapse is an Express.js + EJS application using MongoDB, Passport local authentication, Cloudinary uploads and server-rendered pages.

## Included modules
- Student registration, login and session-based authentication
- Student profile and QR ID views
- Subject registration
- Faculty directory
- Notes and previous-year question paper library
- Student contributions and Cloudinary uploads
- Results pages
- Responsive navigation and theme preference

## Requirements
- Node.js 20 or newer
- MongoDB Atlas (or a reachable MongoDB instance)
- Cloudinary account for file uploads

## Run locally (Windows / VS Code)
1. Extract the ZIP and open the `Synapse-2.0` folder in VS Code.
2. Open the VS Code terminal in that folder.
3. Install packages:

   ```powershell
   npm install
   ```

4. Copy `.env.example` to `.env` and replace the placeholder values. Set `DB_URI` to your MongoDB connection string and enter your Cloudinary credentials.
5. Start the development server:

   ```powershell
   npm run dev
   ```

6. Open `http://localhost:3000`.

## Environment variables
- `NODE_ENV`: use `development` locally and `production` on Vercel
- `PORT`: local server port (defaults to 3000)
- `DB_URI`: MongoDB connection string
- `SESSION_SECRET`: long, random session secret
- `CLOUD_NAME`, `CLOUD_KEY`, `CLOUD_SECRET`: Cloudinary credentials used for uploads

Never commit `.env` or paste production credentials into source code.

## Vercel static assets
The `public/` directory at the repository root is the Vercel static-asset directory. It mirrors `src/public/` so URLs such as `/stylesheets/app.css`, `/javascript/theme.js`, and `/brand/synapse-mark.svg` are served by Vercel's CDN. Keep both directories in sync when adding or changing frontend assets. Express `express.static()` remains enabled for local development.

## Deploy to Vercel
This project uses a Vercel Node.js function at `api/index.js`. The Express application is exported from `src/index.js`; the local listener is isolated in `src/server.js`.

1. Push the complete `Synapse-2.0` folder to a private or public GitHub repository. Ensure `.env` is not committed.
2. In Vercel, choose **Add New → Project**, import that GitHub repository, and set the Root Directory to `Synapse-2.0` if the repository contains a parent folder.
3. Use the default Node.js build settings. No frontend build command is required.
4. In **Project Settings → Environment Variables**, add `NODE_ENV=production`, `DB_URI`, `SESSION_SECRET`, `CLOUD_NAME`, `CLOUD_KEY`, and `CLOUD_SECRET` for Production (and Preview if needed).
5. In MongoDB Atlas, add the Vercel deployment's outbound access as permitted by your security policy. For initial testing, Atlas Network Access may temporarily allow `0.0.0.0/0`; use stronger network restrictions where your hosting/network setup supports them.
6. Deploy. Test the homepage, registration, login/logout, student pages, subject registration, faculty pages, notes/PYQ browsing and uploads.

## Important production notes
- MongoDB Atlas and Cloudinary are external services and must be configured before the corresponding features can work.
- Existing student/faculty/course/result content is not automatically populated; add or import the real institution data before public launch.
- Test with a separate staging database before using real student records.
- Do not use real student personal information until access controls and data handling have been reviewed.
