# PrintDesk (web)

## Put it online
1. Supabase: create a project.
2. Authentication settings: turn ON "Allow anonymous sign-ins". To allow shop-owner accounts to sign in immediately, turn OFF email confirmations in Authentication > Providers > Email.
3. Put your project URL and anon/publishable key in config.js.
4. Run schema.sql in the SQL Editor, then run username_auth.sql once to enable username sign-in.
5. Deploy the Supabase Edge Function in supabase/functions/username-login. Install the Supabase CLI, run `supabase login`, link the project with `supabase link --project-ref YOUR_PROJECT_REF`, then run `supabase functions deploy username-login`. Supabase provides the function with its project URL and API keys.
6. Push this folder to a GitHub repo, import it in Vercel (framework: Other, no build command).
7. Open the site, create an account and shop, download the QR. Vercel serves HTTPS, which is required for service workers and PWA installation.

## Install as an app
PrintDesk includes a web app manifest, icons, and a service worker that caches the app shell and its CDN libraries for repeat visits. Use your browser's Install app / Add to Home Screen option after visiting the deployed HTTPS site. The app shell can reopen offline, but shop data, file uploads, and order updates still require an internet connection to reach Supabase.

Shop owners can sign up with an email, username, or both, plus a password; at least one identifier is required. They can sign in with whichever identifier they registered. Username sign-in requires the `username_auth.sql` database setup and the deployed `username-login` Edge Function. Email confirmation must be disabled for immediate sign-in and for username-only accounts. Accounts without a real email cannot use email-based password recovery; recovery must be handled manually.

## Shop PC
Open the site in Chrome, log in, keep it open. Print opens Chrome's print box:
pick printer, paper size, colour and copies there, following the customer's answers.

## Test before showing anyone
Scan the QR with a phone. Send a photo and a PDF. Print both, press Ready, check the phone updates.

## Limits
- Vercel's free plan is non-commercial: demos only. Move before taking money.
- Anyone with a shop link can send files. Check each one before printing.
- Delete unfinished orders' files from Supabase Storage now and then.
