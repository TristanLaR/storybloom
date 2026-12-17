import { v } from "convex/values";

export const printProof = v.object({
  bookUpdated: v.number(),
  pages: v.array(v.number()),
  lowResolution: v.boolean(),
  width: v.number(),
  height: v.number(),
});
