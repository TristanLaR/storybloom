// Auth config for Convex (JWT verification)
// The main auth setup is in auth.ts
export default {
  providers: [
    {
      domain: process.env.CONVEX_SITE_URL,
      applicationID: "convex",
    },
  ],
};
