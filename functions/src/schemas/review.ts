import { z } from "zod";

// Office reply to a customer's visit review. One reply per review; sending again replaces it.
export const replyToReviewSchema = z.object({
  reviewId: z.string().min(1).max(160).regex(/^[A-Za-z0-9_-]+$/),
  text: z.string().trim().min(2).max(500),
}).strict();
