# StoryBloom Deployment Guide

This guide covers deploying StoryBloom to production using Vercel (frontend) and Convex Cloud (backend).

## Prerequisites

- Node.js 18+ installed
- Git repository connected to GitHub
- Accounts created for:
  - [Vercel](https://vercel.com)
  - [Convex](https://convex.dev)
  - [Stripe](https://stripe.com)
  - [OpenAI Platform](https://platform.openai.com/api-keys) for a server-side project key
  - [Google Cloud Console](https://console.cloud.google.com) (for OAuth)
  - Optional [Lulu sandbox](https://developers.sandbox.lulu.com/user-profile/api-keys) for full quotes and print file checks

## Step 1: Deploy Convex Backend

### 1.1 Create Convex Project

1. Log in to [Convex Dashboard](https://dashboard.convex.dev)
2. Click "New Project"
3. Name it `storybloom-production`
4. Note the deployment URL (e.g., `https://abc123.convex.cloud`)

### 1.2 Deploy Convex Functions

```bash
# Install Convex CLI if not already installed
npm install -g convex

# Login to Convex
npx convex login

# Deploy to production
npx convex deploy --prod
```

### 1.3 Configure Convex Environment Variables

In the Convex Dashboard, navigate to Settings > Environment Variables and add:

| Variable | Description |
|----------|-------------|
| `OPENAI_API_KEY` | Server-only OpenAI project key with access to the Responses and Images APIs. Set this on the Convex deployment. |
| `STORYBLOOM_TESTER_ID` | Optional Convex user ID for a single tester on a development deployment. Leave unset in production. |
| `STRIPE_SECRET_KEY` | Stripe secret key (live mode: `sk_live_...`) |
| `STRIPE_WEBHOOK_SECRET` | Stripe webhook signing secret |
| `LULU_SANDBOX_KEY` | Optional sandbox client key, development Convex only |
| `LULU_SANDBOX_SECRET` | Optional sandbox client secret for OAuth and webhook verification, development Convex only |
| `GOOGLE_CLIENT_ID` | Google OAuth client ID |
| `GOOGLE_CLIENT_SECRET` | Google OAuth client secret |
| `APPLE_CLIENT_ID` | Apple Sign In client ID |
| `APPLE_CLIENT_SECRET` | Apple Sign In client secret |

## Step 2: Deploy to Vercel

### 2.1 Import Project

1. Log in to [Vercel Dashboard](https://vercel.com/dashboard)
2. Click "Import Project"
3. Select your GitHub repository
4. Choose the `main` branch

### 2.2 Configure Build Settings

Vercel should auto-detect Next.js. Verify these settings:

- **Framework Preset**: Next.js
- **Build Command**: `npm run build`
- **Output Directory**: `.next`
- **Install Command**: `npm install`

### 2.3 Configure Environment Variables

Add these environment variables in Vercel:

| Variable | Value |
|----------|-------|
| `NEXT_PUBLIC_CONVEX_URL` | Your Convex deployment URL |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | Stripe publishable key (`pk_live_...`) |
| `OPENAI_API_KEY` | Server-only key for the wizard’s on-demand titles and covers. The Next.js server cannot read the Convex deployment’s key. |

For local previews, set `OPENAI_API_KEY` in `.env.local` and restart Next.js. Never prefix this key with `NEXT_PUBLIC_`. Without it, visitors can still try the wizard with sample artwork.

On the Details step, the privacy agreement covers AI titles and covers. A title hint uses GPT-6 Luna on request. A cover uses a 1024 × 1024 illustration with the selected style reference, up to five views per character (main photo first), and up to two labeled story photos. The total limit is 14 photos per book. Photos must be JPG, PNG or WebP up to 2 MB each. The browser resizes large sets to fit a 4 MiB cover upload budget. Text generation receives the notes and labels without the images. Up to three matching covers are cached in memory until the wizard closes, reloads or resets. The publisher pays API costs even when the preview is free to the reader.

Character portraits require `OPENAI_API_KEY` in Convex. Adding a character with photos or an appearance description in **My characters** requests one billable 1K watercolor portrait. The wizard has a separate checkbox for portraits. Signing in, opening the library and editing details make no portrait requests. Use **Paint portrait** for characters saved without a portrait. Failed attempts require a manual retry and may incur charges. Convex allows 12 attempts per account every ten minutes.

The preview route limits each server process to 48 title requests and 12 covers per ten minutes. Before public launch, add a shared rate limit and monitor usage across instances.

Local development on localhost or 127.0.0.1 also allows up to 12 text-only story tests per ten minutes. Choose **Continue to checkout** and **Test story locally** to use the same writer and editor as paid planner books. Each new draft, including a comparison draft, uses two billable OpenAI text requests. It creates no payment or interior artwork. The production build rejects local story requests.

For paid books, deploy the updated Convex schema and functions and configure the server keys, Stripe publishable key and signed webhook. Checkout saves the signed-in user's book and original references, preserving their order for illustrations and revisions. Drafts in session storage omit the images and their attached notes. Verified payment starts writing. The parent can save edits to the draft before approving the text and starting illustrations.

### 2.4 Deploy

Click "Deploy" and wait for the build to complete.

## Step 3: Configure Webhooks

### 3.1 Stripe Webhooks

1. Go to [Stripe Dashboard > Webhooks](https://dashboard.stripe.com/webhooks)
2. Click "Add endpoint"
3. Set endpoint URL: `https://your-convex-url.convex.site/stripe-webhook`
4. Select events:
   - `payment_intent.succeeded`
   - `payment_intent.payment_failed`
   - `charge.refunded`
5. Copy the signing secret and add to Convex as `STRIPE_WEBHOOK_SECRET`

### Test books and paid books

The homepage sample personalizes four existing scenes in the browser and makes no model requests. All retail amounts are USD and live in [pricing.ts](convex/lib/pricing.ts). A digital book costs $14.99 with five illustration revisions. Each additional revision costs $0.99. The $39.99–$49.99 hardcover estimate includes digital. Print checkout stays closed until Lulu costs and retail totals are confirmed.

Use separate Convex deployments and matching Stripe keys and webhook secrets for test and live mode. Set `OPENAI_API_KEY` in Convex before enabling checkout. Keep the key out of client code, logs and public environment variables. Use a dedicated project to track usage. Check [OpenAI pricing](https://openai.com/api/pricing/) before running a book.

[Model settings](convex/lib/config.ts) select [GPT-6.2 Sol](https://developers.openai.com/api/docs/models/gpt-6.2-sol) with medium reasoning for the story and illustration prompts. For planner books, the writer proposes three premises, picks one and drafts 11 scenes. A separate request reviews the original brief and the paired words and picture descriptions without the writer’s planning notes. Only a complete, approved review can open the manuscript. The account stores both exchanges together in creation history. Both facing-page and panoramic stories now use this two-request process. The editor records the motivation, page turn, and staging of every scene, citing the preceding passage after edits. Incomplete reviews or unresolved issues stop the manuscript before illustration. Earlier panoramic books keep their layout. The [image generation settings](https://developers.openai.com/api/docs/guides/image-generation#size-and-quality-options) vary by payment mode.

| Access | Image model | Quality | Legacy panorama | Square illustration or edit |
|---|---|---|---|---|
| Developer or Stripe test | GPT-Image-2.6 Flare | Medium | 2048 × 1024 | 1024 × 1024 |
| Verified live payment | GPT-Image-2.6 Sunburst | High | 3840 × 1920 | 2880 × 2880 |

For a cost check, set `DEBUG=true` in a development Convex deployment and run one test book. Filter Convex logs for `OpenAI token usage`. The counters include the model, endpoint and the usage counts returned by OpenAI. Story text, prompts and images are excluded. Unset `DEBUG` after measuring.

Use [standard API rates](https://developers.openai.com/api/docs/pricing/) to price the counts. For stories, reasoning is already included in output. For illustrations, price the text and image inputs separately and count output once. The [image calculator](https://developers.openai.com/api/docs/guides/image-generation#calculating-costs) only estimates the output. Check the project billing dashboard for actual charges, including retries and caching.

Convex installs Sharp as an [external Node package](https://docs.convex.dev/functions/bundling#external-packages) using `convex.json`. The planner saves the 1024 × 1024 preview JPEG with the book before payment. The final cover uses this same image, so the print proof flags its lower resolution. Check print resolution separately before enabling print checkout.

- For a 1K test, use Stripe test checkout, or set `STORYBLOOM_TESTER_ID` to a test account’s Convex users document ID and choose **Generate 1K book**. Remove the variable when finished. Either route can incur OpenAI API charges. Use fictitious names and test images.
- A verified live Stripe payment of 1,499 USD cents for that book unlocks high resolution. The server checks the owner, payment mode and amount. A checkout redirect alone grants no access. Never use live payments for development.
- Digital planner books open on the approved cover. Pages 2–23 pair 11 square illustrations on the left with story text opposite. Page 24 holds the optional dedication and StoryBloom credit. The printed edition has a separate cover wrap and a title leaf as its first interior page. Only books started with sample art need a new cover after approval. Earlier illustrated books retain their page layout. Up to 14 reference photos and earlier artwork guide the illustrations.
- Once the full set of illustrations is saved, a background action makes one additional billable OpenAI request to compare the final text, character names, illustration notes, and small copies of the generated cover and 11 scenes. This review excludes reference photos, consumes no illustration credits and never regenerates pictures. The book opens even if the check fails. Changes to the reviewed text or images clear the live report. Previous reports remain in creation history. Deploy the Convex schema and functions together with the editor. Existing books are not automatically reviewed.
- If editorial review fails, retrying the same brief reuses the saved writer draft. A changed brief starts fresh. Anonymous local tests can retry in the same tab for up to ten minutes while the development server stays running. Each text request has a two-minute timeout.
- Resume a failed book to reuse the story and completed images at the selected resolution. A failed request can still incur provider charges. The worker never retries an image automatically.
- A successful edit, cutout, cover change or subject separation uses one customer revision. Separation needs two image edits to isolate the subject and repair the original background. Inspect the edges and positioning with representative art before launch. Moving and resizing layers makes no model calls.
- Run `npm test` for local checks with simulated payments and model responses. Confirm on a development deployment that the signed test event starts only one job, each square test page is 1024 × 1024, and moved layers appear in the exported PDF.

### 3.2 Lulu hardcover preview

Sign in locally and visit `/book/sample/order` or choose **Hardcover preview** in a saved book.
On a hosted development deployment, the sandbox tools are limited to the user selected by
`STORYBLOOM_TESTER_ID`. Other users see the retail estimate and a notice that orders are closed.

- **Printing** uses the [published USD rates](https://assets.lulu.com/media/specs/lulu-print-api-spec-sheet.xlsx)
  in [product.ts](convex/lulu/product.ts). The matte 8½-inch square hardcover uses premium color on
  coated white paper. Recheck the rates before relying on an estimate.
- **Check delivery options** requests sandbox rates for the format, page count, quantity and a sample
  destination in the US, Canada or UK. This works without a Lulu account. It sends no book content.
- **Get full estimate** needs both [sandbox credentials](https://developers.sandbox.lulu.com/user-profile/api-keys)
  in Convex. It uses a fixed sample address and includes Lulu fees and taxes. Keep secrets out of
  Next.js and client code.
- **Check PDFs with Lulu** is available on completed illustrations with sandbox credentials and
  publicly reachable HTTPS storage. Use fictional test content. This action stores the interior
  and full wrap PDFs in Convex and shares their download URLs with Lulu for validation. The interior
  includes ⅛-inch bleed. The cover uses dimensions returned for that paper and page count.
  Review the results and check artwork flagged below 300 ppi. Localhost files cannot be checked remotely.
- **Status updates** use the optional `PRINT_JOB_STATUS_CHANGED` webhook at
  `https://<deployment>.convex.site/lulu-webhook`. The receiver verifies the raw body with the
  sandbox client secret and matches both order and job IDs. No subscription is created automatically.

The [Print API](https://api.lulu.com/docs/) client targets only `api.sandbox.lulu.com`.
Hardcover checkout and job submission are disabled, including when credentials are present.
There is no automatic order after payment or validation. Run `npm test` for offline coverage.

## Step 4: Custom Domain (Optional)

### 4.1 Add Domain in Vercel

1. Go to your project in Vercel Dashboard
2. Navigate to Settings > Domains
3. Add your custom domain (e.g., `storybloom.com`)
4. Follow DNS configuration instructions

### 4.2 SSL Configuration

Vercel automatically provisions SSL certificates for custom domains. No additional configuration needed.

## Step 5: Post-Deployment Verification

### 5.1 Test Checklist

- [ ] Homepage loads correctly
- [ ] User can sign up / log in with Google
- [ ] User can create a new book
- [ ] AI story generation works
- [ ] AI image generation works
- [ ] PDF generation works
- [ ] Stripe checkout works
- [ ] The sample hardcover preview returns sandbox delivery options and keeps checkout closed
- [ ] Webhooks receive and process events

### 5.2 Health Check Endpoints

- Frontend: `https://your-domain.com` (should return 200)
- Convex: `https://your-convex-url.convex.cloud/health` (should return 200)

## Troubleshooting

### Common Issues

**Build fails on Vercel**
- Check that all dependencies are listed in `package.json`
- Verify environment variables are set correctly
- Check build logs for specific error messages

**Convex functions not working**
- Verify Convex deployment URL is correct in Vercel env vars
- Check Convex Dashboard logs for errors
- Ensure all Convex environment variables are set

**Stripe payments failing**
- Verify using live keys, not test keys
- Check Stripe Dashboard for error logs
- Ensure webhook endpoint is correctly configured

**OAuth login not working**
- Verify redirect URIs in Google Cloud Console
- Check that client ID/secret are correct
- Ensure production domain is in allowed origins

## Environment Variables Summary

### Vercel (Frontend)

```env
NEXT_PUBLIC_CONVEX_URL=https://xxx.convex.cloud
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_live_xxx
OPENAI_API_KEY=xxx
```

### Convex (Backend)

```env
OPENAI_API_KEY=xxx
STRIPE_SECRET_KEY=sk_live_xxx
STRIPE_WEBHOOK_SECRET=whsec_xxx
# Optional for development only
# LULU_SANDBOX_KEY=
# LULU_SANDBOX_SECRET=
GOOGLE_CLIENT_ID=xxx.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=xxx
APPLE_CLIENT_ID=xxx
APPLE_CLIENT_SECRET=xxx
```

## Security Best Practices

1. **Never commit secrets** - Use environment variables only
2. **Rotate API keys** regularly
3. **Enable 2FA** on all service accounts
4. **Monitor logs** for unusual activity
5. **Set up alerts** for failed payments and errors

## Support

For deployment issues, contact:
- Vercel Support: https://vercel.com/support
- Convex Support: https://convex.dev/community
- StoryBloom Team: support@storybloom.com
