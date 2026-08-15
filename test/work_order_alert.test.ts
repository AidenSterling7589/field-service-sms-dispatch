import assert from "node:assert/strict";
import test from "node:test";
import { decideWorkOrderAlert, workOrderUpdateSchema } from "../src/work_order_alert.js";

const baseUpdate = {
  workOrderId: "WO-1042",
  customerPhone: "+14155550123",
  customerName: "Maya",
  technicianName: "Riley",
  appointmentWindow: "2:00-4:00 PM",
  photoUrls: ["https://example.com/work-orders/WO-1042/after.jpg"],
  technicianFollowUp: false,
} as const;

test("an on-site update stays quiet", () => {
  const update = workOrderUpdateSchema.parse({ ...baseUpdate, dispatchStatus: "on_site" });
  assert.deepEqual(decideWorkOrderAlert(update), {
    send: false,
    reason: "no_customer_alert_for_status",
  });
});

test("completed work with follow-up includes the recorded photo count", () => {
  const update = workOrderUpdateSchema.parse({
    ...baseUpdate,
    dispatchStatus: "completed",
    technicianFollowUp: true,
  });
  const decision = decideWorkOrderAlert(update);
  assert.equal(decision.send, true);
  if (decision.send) {
    assert.match(decision.body, /1 work photo was recorded/);
    assert.equal(decision.idempotencyKey, "work-order:WO-1042:completed");
  }
});
