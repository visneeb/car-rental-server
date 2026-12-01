import { z } from "zod";
import { paginationSchema } from "../../utils/schemas";

export const auditQuerySchema = paginationSchema
  .extend({
    entityType: z.string().trim().min(1).max(50).optional(),
    entityId: z.uuid().optional(),
    actorId: z.uuid().optional(),
    action: z
      .enum(["CREATE", "UPDATE", "DELETE", "APPROVE", "REJECT", "CANCEL", "LOGIN"])
      .optional(),
  })
  .strict();

export type AuditQuery = z.infer<typeof auditQuerySchema>;
