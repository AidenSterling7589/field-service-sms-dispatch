import { z } from "zod";

export const workOrderUpdateSchema = z.object({
  workOrderId: z.string().min(1).max(80),
  customerPhone: z.string().regex(/^\+[1-9]\d{7,14}$/),
  customerName: z.string().min(1).max(80),
  technicianName: z.string().min(1).max(80),
  dispatchStatus: z.enum(["assigned", "en_route", "on_site", "completed"]),
  appointmentWindow: z.string().min(1).max(120),
  photoUrls: z.array(z.string().url()).max(12),
  technicianFollowUp: z.boolean(),
});

export type WorkOrderUpdate = z.infer<typeof workOrderUpdateSchema>;

export type AlertDecision =
  | { send: false; reason: "no_customer_alert_for_status" }
  | { send: true; to: string; body: string; idempotencyKey: string };

export function decideWorkOrderAlert(update: WorkOrderUpdate): AlertDecision {
  const prefix = `Work order ${update.workOrderId}:`;
  let body: string | undefined;

  if (update.dispatchStatus === "assigned") {
    body = `${prefix} ${update.technicianName} is assigned for ${update.appointmentWindow}.`;
  } else if (update.dispatchStatus === "en_route") {
    body = `${prefix} ${update.technicianName} is on the way for ${update.appointmentWindow}.`;
  } else if (update.dispatchStatus === "completed" && update.technicianFollowUp) {
    const photoNote = update.photoUrls.length > 0
      ? ` ${update.photoUrls.length} work photo${update.photoUrls.length === 1 ? " was" : "s were"} recorded.`
      : "";
    body = `${prefix} service is complete.${photoNote} ${update.technicianName} will follow up.`;
  }

  if (!body) return { send: false, reason: "no_customer_alert_for_status" };
  return {
    send: true,
    to: update.customerPhone,
    body: `Hi ${update.customerName}, ${body}`,
    idempotencyKey: `work-order:${update.workOrderId}:${update.dispatchStatus}`,
  };
}
