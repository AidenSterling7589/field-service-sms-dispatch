import { infrai } from "../src/infrai_sms.js";
import { decideWorkOrderAlert, workOrderUpdateSchema } from "../src/work_order_alert.js";

const customerPhone = process.env.DEMO_CUSTOMER_PHONE;
if (!customerPhone) throw new Error("DEMO_CUSTOMER_PHONE is required");

const update = workOrderUpdateSchema.parse({
  workOrderId: "WO-1042",
  customerPhone,
  customerName: "Maya",
  technicianName: "Riley",
  dispatchStatus: "en_route",
  appointmentWindow: "2:00-4:00 PM",
  photoUrls: [],
  technicianFollowUp: false,
});
const decision = decideWorkOrderAlert(update);
if (!decision.send) throw new Error("Demo update did not produce an alert");

const receipt = await infrai.sms.send({
  to: decision.to,
  body: decision.body,
  idempotency_key: decision.idempotencyKey,
});
console.log(`Sent dispatch alert ${receipt.message_id}`);
