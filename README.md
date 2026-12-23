# VYRO AI — universal creative studio

A starter project for **web, iOS and Android** built with Expo + React Native, Supabase Auth/Postgres/Storage/Edge Functions, Gemini chat and fal.ai media generation.

## What's included

- Universal Expo app: web, iOS and Android from one codebase.
- Email sign-up/sign-in with Supabase.
- AI chat powered by Gemini through a server-side Supabase Edge Function.
- Text-to-video, image-to-video and image generation through fal.ai's queue API.
- Cartoon/anime styles are prompt presets for the image/video models (they are not a separate animation engine).
- Community text board with public posts; database includes likes and comments tables.
- Private user creation library.
- Supabase SQL schema and row-level security policies.

## Important: free usage

The app code and open-source framework are free. Supabase and model providers have their own free quotas, eligibility and rate limits. **AI video generation is generally metered and is not guaranteed to be free.** Gemini chat may be available on a free quota depending on account, region and current provider terms. Check provider pricing before generating. No API key is included in this repository.

## 1. Create the Supabase project

1. Create a project at [Supabase](https://supabase.com/).
2. Open **SQL Editor** and run `supabase/migrations/001_vyro_schema.sql`.
3. In **Project Settings → API**, copy the Project URL and publishable/anon key.
4. In Supabase **Authentication → Providers → Email**, enable email sign-up. For quick testing you can turn off email confirmation; for a public app keep confirmation enabled.

## 2. Configure the app

Copy `.env.example` to `.env` and fill in:

```env
EXPO_PUBLIC_SUPABASE_URL=https://iiwpfzwynhpisqtlflqd.supabase.co/rest/v1/ 
EXPO_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_AjND468nxLQ6CzrSge9xFA_geBx3yg8
```

The `EXPO_PUBLIC_` values are public client configuration, not secrets. Never put a service-role key, Gemini key or fal key in this file or in client-side code.

## 3. Add provider secrets to Supabase

Create provider API keys in their official dashboards:

- Gemini API key: [Google AI Studio](https://aistudio.google.com/app/apikey)
- fal API key: [fal.ai dashboard](https://fal.ai/dashboard/keys)

Install the Supabase CLI, sign in, link this folder to your project, then set secrets:

```bash
supabase login
supabase link --project-ref YOUR_PROJECT_REF
supabase secrets set GEMINI_API_KEY=YOUR_GEMINI_KEY FAL_KEY=YOUR_FAL_KEY
```

Optional model overrides (the defaults are in `supabase/functions/vyro-api/index.ts`):

```bash
supabase secrets set FAL_VIDEO_MODEL=fal-ai/wan/v2.2-a14b/text-to-video
supabase secrets set FAL_IMAGE_TO_VIDEO_MODEL=fal-ai/wan/v2.2-a14b/image-to-video
supabase secrets set FAL_IMAGE_MODEL=fal-ai/flux/dev
```

Model IDs and input schemas can change. Check the selected model's current page in the [fal model catalog](https://fal.ai/models) if a provider returns an unknown model or validation error. Provider availability and price depend on the model.

Deploy the Edge Function:

```bash
supabase functions deploy vyro-api
```

The function requires a signed-in Supabase user. This keeps provider keys on the server and avoids exposing them in the app bundle.

## 4. Run locally

```bash
npm install
npx expo install --check
npx expo start
```

- Press `w` for web.
- Scan the QR code with Expo Go for iOS or Android.

If the installed Expo SDK template reports dependency mismatches, run `npx expo install --fix` and use the SDK version selected by the Expo installer.

## 5. Deploy the website

Build the web app:

```bash
npx expo export --platform web
```

Deploy the generated `dist/` folder to Vercel, Netlify, or another static host. Add the two `EXPO_PUBLIC_` Supabase variables to the host's environment settings and rebuild.

## 6. Build mobile apps

For store-ready iOS/Android binaries, use [EAS Build](https://docs.expo.dev/build/introduction/):

```bash
npm install -g eas-cli
eas login
eas build:configure
eas build --platform android
eas build --platform ios
```

iOS App Store distribution requires an Apple Developer account. Google Play publishing requires a Play Console account. Expo Go is enough for initial device testing.

## GitHub

Create a new empty GitHub repository, then from this folder:

```bash
git init
git add .
git commit -m "Build VYRO AI universal creative studio"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPOSITORY.git
git push -u origin main
```

Do not commit `.env`. `.gitignore` already excludes it.

## Current scope and honest limitations

- Chat and generation need provider secrets and a deployed Edge Function before they work.
- Media requests require an authenticated user.
- Video/image output links are saved in the user's private `creations` table. Reference uploads use a private Storage bucket and temporary signed URLs. The model provider controls generated-file retention and output URL expiry; download or copy important outputs promptly.
- The Community tab currently supports reading and publishing text posts. Likes and comments tables/policies are included for the next UI pass but their controls are not wired into this starter screen yet.
- Cartoon styles are prompt-based. This does not include character rigging, lip-sync, timeline editing or a custom-trained animation model.
- Add rate limits, moderation, quotas, abuse prevention, storage lifecycle rules and billing controls before opening this to the public.
