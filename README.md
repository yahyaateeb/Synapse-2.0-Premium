# SYNAPSE 2.0 Premium — Academic LMS & Collaboration Platform

Synapse 2.0 Premium is a full-stack academic Learning Management System (LMS) and campus collaboration platform built with **Node.js, Express, EJS, MongoDB Atlas (Mongoose), Passport.js, Multer, and Cloudinary**, designed for **Vercel** serverless deployment and local development.

## Key Portals & Features
- **Unified Role-Based Authentication**: Single login (`/login`) supporting Email or Student USN across `student`, `faculty`, and `admin` roles, with automatic migration for legacy `Student` records, session persistence (`connect-mongo`), CSRF token protection, password reset flow, and account activation/deactivation.
- **Admin Portal (`/admin/dashboard`)**: Platform statistics, user & role management, student contribution moderation (approve/reject with reason), resource & report moderation, Department & Subject CRUD, Live Faculty Directory CMS, Announcements CMS, Live Homepage CMS & Platform Settings (`SiteConfig`), and Activity Logs.
- **Faculty Portal (`/faculty-portal/dashboard`)**: Faculty profile editing with Cloudinary photo upload, Notes/PYQ publishing, student contribution review queue, and department/student academic announcements.
- **Student Portal (`/student/dashboard`)**: Personalized dashboard, profile editing, Campus QR ID, contribution history & status tracking, bookmarks, in-app notification center, subject registration, and academic results.
- **Academic Resource Libraries (`/notes`, `/pyqs`)**: Search and filter by keyword, department, semester, and year, with embedded PDF preview, download tracking, star ratings & reviews, comments/discussions, bookmarks, and issue reporting.

---

### New in this rebuild — Campus Chat
- Signed-in Synapse users can post to a shared campus room using a session-generated alias; names, email addresses and USNs are not displayed.
- Messages are limited to 500 characters, with per-account send throttling and a report action.
- Messages with three distinct reports are automatically hidden. This is a basic safety layer, not a substitute for active moderation.
- Do not share personal, confidential, threatening, discriminatory or identifying information. Chat is public to signed-in users and is not end-to-end encrypted.

### Performance and reliability changes
- Cached site configuration for 30 seconds and parallelized common template lookups to reduce sequential database waits on every page.
- Added bounded MongoDB connection/pool settings and query timeouts for chat operations.
- Login remains compatible with the existing User and legacy Student account collections; existing database and Cloudinary setup are retained.

## 1. Local Setup (Windows PowerShell)

1. **Extract the project** and open the folder in Visual Studio Code.
2. **Open a PowerShell terminal** in the project root and install dependencies:
   ```powershell
   npm install
   ```
3. **Create your local `.env` file** from `.env.example` (never commit `.env` to GitHub):
   ```powershell
   Copy-Item .env.example .env
   ```
4. **Edit `.env`** and fill in your rotated credentials:
   - `DB_URI` — Your MongoDB Atlas connection string (`mongodb+srv://<username>:<password>@synapsecluster.y0h6wz8.mongodb.net/synapse?retryWrites=true&w=majority`).
   - `SESSION_SECRET` — A random string of at least 32 characters.
   - `CLOUD_NAME`, `CLOUD_KEY`, `CLOUD_SECRET` — Your Cloudinary credentials.

---

## 2. Create the First Administrator Securely

Admin accounts cannot be created through public registration. Run the interactive bootstrap command:
```powershell
npm run create-admin
```
Enter your Admin Name, Email, Department, and a strong Password (8+ characters).

---

## 3. Run Locally

```powershell
npm run dev
```
Or for production mode:
```powershell
npm start
```
Open `http://localhost:3000` in your browser.

---

## 4. Deploy to Vercel

1. Push your updated repository to **GitHub** (verify `.gitignore` excludes `.env` and `node_modules`).
2. In the **Vercel Dashboard**, import or redeploy the GitHub repository.
3. Go to **Project Settings -> Environment Variables** and add:
   - `NODE_ENV` = `production`
   - `DB_URI` = your MongoDB Atlas connection string
   - `SESSION_SECRET` = your 32+ character secret
   - `CLOUD_NAME`, `CLOUD_KEY`, `CLOUD_SECRET` = your Cloudinary credentials
4. In **MongoDB Atlas -> Network Access**, allow Vercel's IP access or configure your cluster network policy appropriately, and ensure the database user password has been rotated from any previously exposed credentials.
5. Redeploy on Vercel.

---

## 5. Verification Checklist

- **Student**: Register at `/register`, sign in at `/login`, browse `/notes` and `/pyqs`, bookmark & comment on `/resources/note/:id`, upload a contribution at `/addnotes` (verify status is `PENDING` on `/student/contributions`), and confirm `/admin/dashboard` redirects with a permission error.
- **Faculty**: Sign in as a faculty user, open `/faculty-portal/dashboard`, update profile & photo at `/faculty-portal/profile`, review pending student contributions at `/faculty-portal/contributions`, and publish an announcement at `/faculty-portal/announcements`.
- **Admin**: Sign in with the account created via `npm run create-admin`, open `/admin/dashboard`, manage users at `/admin/users`, approve/reject contributions at `/admin/contributions`, add a department/subject at `/admin/academics`, edit homepage text at `/admin/cms`, and verify changes appear live on `/home`.
