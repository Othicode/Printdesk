# PrintDesk (web)

## Put it online
1. Supabase: create a project. SQL Editor > paste schema.sql > Run.
2. Authentication settings: turn ON "Allow anonymous sign-ins", turn OFF "Confirm email" (demo only).
3. Put your project URL and anon/publishable key in config.js.
4. Push this folder to a GitHub repo, import it in Vercel (framework: Other, no build command).
5. Open the site, create an account and shop, download the QR. Vercel serves HTTPS, which is required for service workers and PWA installation.

## Install as an app
PrintDesk includes a web app manifest, icons, and a service worker that caches the app shell and its CDN libraries for repeat visits. Use your browser's Install app / Add to Home Screen option after visiting the deployed HTTPS site. The app shell can reopen offline, but shop data, file uploads, and order updates still require an internet connection to reach Supabase.

## Shop PC
Open the site in Chrome, log in, keep it open. Print opens Chrome's print box:
pick printer, paper size, colour and copies there, following the customer's answers.

## Test before showing anyone
Scan the QR with a phone. Send a photo and a PDF. Print both, press Ready, check the phone updates.

## Limits
- Vercel's free plan is non-commercial: demos only. Move before taking money.
- Anyone with a shop link can send files. Check each one before printing.
- Delete unfinished orders' files from Supabase Storage now and then.
