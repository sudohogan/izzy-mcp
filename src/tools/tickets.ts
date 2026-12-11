import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { api } from "../api.ts";
import { compact, ok, run } from "./helpers.ts";

const eventId = z
  .string()
  .regex(/^[a-f\d]{24}$/i, "Must be a 24-character event id, as returned by create_event")
  .describe("The event's _id");

export function registerTicketTools(server: McpServer) {
  server.registerTool(
    "create_ticket",
    {
      title: "Create ticket",
      description:
        "Add a ticket type (e.g. Regular, VIP) to an existing event. " +
        "Prices are in NGN. Omit price for a free ticket; paid tickets must cost at least 200.",
      inputSchema: {
        eventId,
        title: z.string().min(1).describe("Ticket name, e.g. VIP"),
        quantity: z.number().int().min(1).describe("Total number of tickets available"),
        price: z.number().min(200).optional().describe("Price in NGN, minimum 200. Omit for a free ticket."),
        attendeeCharge: z
          .boolean()
          .describe("Whether the attendee (buyer) bears the platform charge instead of the organizer. Ask the organizer if unsure."),
        purchaseLimit: z.number().int().min(1).max(5).describe("Max tickets one person can buy in one purchase (1 to 5)"),
        groupSize: z
          .number()
          .int()
          .min(1)
          .optional()
          .describe("For group tickets: how many people a single ticket covers. Omit for single-person tickets."),
        perks: z.string().max(201).optional().describe("What the ticket includes (max 201 characters)"),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    },
    ({ eventId, ...ticket }) =>
      run(async () => {
        // The API rejects unknown keys (Joi .unknown(false)), so only send fields declared above.
        const created = await api.post<unknown>(`/v1/event/ticket/${eventId}`, compact(ticket));
        return ok(created, "Ticket created.");
      }),
  );
}