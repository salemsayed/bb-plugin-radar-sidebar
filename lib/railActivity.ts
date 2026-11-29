import { z } from "zod";

const item = z.object({ key: z.string(), title: z.string(), status: z.string(), group: z.enum(["stuck", "working", "waiting", "done"]) });
const activity = z.object({ threadId: z.string(), work: item.nullable(), blocker: item.nullable(), reply: z.string().nullable(), replyAt: z.number().nullable() });
export const activityContract = { rail_activity: { input: z.null(), output: z.object({ bots: z.array(activity) }) } };
export type RailActivity = z.infer<typeof activity>;
export type ActivityItem = z.infer<typeof item>;
