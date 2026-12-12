This is a Next.js app for Scholia web notes and verse context.

## Environment Variables

Create a local env file before running the app:

```bash
cp .env.example .env.local
```

Required:

- `NEXT_PUBLIC_SCHOLIA_API_URL` - Base URL for the backend API (for example `https://api.yourdomain.com/api/v1`).
- `NEXT_PUBLIC_SUPABASE_URL` - Supabase project URL (Project Settings -> Data API).
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` - Supabase publishable key, `sb_publishable_...` (Project Settings -> API Keys).

Production note:

- `NEXT_PUBLIC_SCHOLIA_API_URL` must be set in deployment environments.
- The `sb_secret_...` key is never used by this app and must not be committed.

## Authentication

Identity is handled by Supabase Auth in the browser. Sign-up, sign-in, Google
OAuth and password recovery all talk to Supabase directly; the Scholia API only
verifies the resulting JWT, which is sent as `Authorization: Bearer <token>`.

Routes:

- `/sign-in`, `/sign-up`, `/forgot-password`, `/update-password`, `/check-email`
- `/auth/callback` - where Supabase returns after OAuth, email confirmation and
  password recovery
- `/settings/api-keys` - mint and revoke long-lived keys for scripts

Two Supabase project settings are required, and the app fails in confusing ways
without them:

1. **Authentication -> JWT Keys -> migrate to asymmetric signing keys** (ES256 or
   RS256). The API verifies tokens against the project's published public keys
   and rejects the legacy shared HS256 secret, which publishes none. Check with:

   ```bash
   curl https://<project-ref>.supabase.co/auth/v1/.well-known/jwks.json
   ```

   An empty `{"keys":[]}` means the project has not been migrated, and every
   request to the API will come back as `Missing or invalid credentials`.

2. **Authentication -> URL Configuration -> Redirect URLs** must include
   `{your-origin}/auth/callback`, e.g. `http://localhost:3000/auth/callback`.
   Supabase silently falls back to the project's Site URL for any target that is
   not on that list, so confirmation and recovery links land in the wrong place.
   The route guards forward a stray code to `/auth/callback` anyway, but the
   allow list is the real fix.

"Continue with Google" additionally requires the Google provider to be enabled in
Supabase; the button surfaces Supabase's error until it is.

## App routes

- `/` - public landing page
- `/notes` - the studio (sign-in required); `/notes?note=<id>` opens a note
- `/p/<token>` - a published note, readable without an account (server-rendered, with link previews)
- `/shared/<token>` - joins a note through an invite link (sign-in required)
- `/sign-in`, `/sign-up`, ... - auth screens, with the onboarding tour beside the form

Requires API migration `0005_organize_and_publish.sql` (folders, tags, publishing) and the corpus with
schema version 5 (translations, chapter reading).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
