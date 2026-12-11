import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { api } from "../api.ts";
import { compact, fail, ok, run } from "./helpers.ts";

/** Mirrors the platform's Category enum. ("All" is left out: it is a browse filter.) */
export const EVENT_CATEGORIES = [
  "Business_And_Professional",
  "Celebrations_And_Festivals",
  "Charity_And_Causes",
  "Community_And_Culture",
  "Education",
  "Entertainment_And_Arts",
  "Fashion_And_Lifestyle",
  "Games_And_Hobbies",
  "Religious_And_Spiritual",
  "Sports_And_Fitness",
  "Technology_And_Innovation",
] as const;

const isoDateTime = z
  .string()
  .datetime({ offset: true })
  .describe("ISO 8601 date-time with timezone, e.g. 2026-12-31T19:00:00+01:00 (Lagos time) or ...Z for UTC");

const socials = z
  .object({
    facebook: z.string().optional(),
    instagram: z.string().optional(),
    x: z.string().optional(),
    tiktok: z.string().optional(),
    youtube: z.string().optional(),
    linkedIn: z.string().optional(),
  })
  .describe("Social handles (not full URLs); the platform adds the URL prefix. Omit entirely if the event has none.");

/** POST responds 201 with: { message: string, _id: string } */
interface CreateEventResponse {
  message: string;
  _id: string;
}

export function registerEventTools(server: McpServer) {
  server.registerTool(
    "create_event",
    {
      title: "Create physical event",
      description:
        "Create a new PHYSICAL (in-person) event on Izzy Africa and return its _id. " +
        "Virtual events are not supported by this tool yet. " +
        "Rules enforced by the platform: the start date must be tomorrow or later (Africa/Lagos time, today is not allowed); " +
        "you cannot create two events with the same title on the same account (returns 409 with the existing eventId); " +
        "vendor accounts cannot create events. " +
        "Tickets are added afterwards with create_ticket using the returned _id.",
      inputSchema: {
        title: z.string().min(1).describe("Public event name"),
        description: z.string().min(10).describe("Event description, at least 10 characters (basic HTML allowed)"),
        startDate: isoDateTime,
        endDate: isoDateTime,
        location: z.string().min(1).describe("Venue name / address"),
        city: z.string().min(1),
        category: z.enum(EVENT_CATEGORIES),
        access: z.enum(["Private", "Public"]).describe("Who can see the event"),
        homepage: z
          .boolean()
          .default(false)
          .describe("Show the event on the Izzy Africa homepage. This is the organizer's choice: ask them; defaults to false."),
        recurring: z.enum(["Weekly", "Monthly", "Biannually", "Yearly"]).optional(),
        tags: z.array(z.string()).optional(),
        faq: z
          .array(
            z.object({
              question: z.string().min(1).max(50).describe("Max 50 characters"),
              answer: z.string().min(1),
            }),
          )
          .optional(),
        extras: z
          .array(
            z.object({
              question: z.string().min(1).describe("Extra question asked to attendees when they get a ticket"),
              isRequired: z.boolean().default(false),
            }),
          )
          .optional(),
        socials: socials.optional(),
        age: z.number().int().min(0).optional().describe("Minimum attendee age, if restricted"),
        refund: z.boolean().optional().describe("Whether refunds are allowed"),
        refundDays: z.number().int().min(0).optional().describe("Days before the event that refunds are allowed"),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    },
    ({ socials: socialsInput, ...event }) =>
      run(async () => {
        if (new Date(event.endDate) <= new Date(event.startDate)) {
          return fail("endDate must be after startDate.");
        }

        const payload = {
          ...compact(event),
          mode: "Physical",
          // The API validator requires a socials object, so always send one with every key present.
          socials: {
            facebook: "",
            instagram: "",
            x: "",
            tiktok: "",
            youtube: "",
            linkedIn: "",
            ...compact(socialsInput ?? {}),
          },
        };

        const created = await api.post<CreateEventResponse>("/v1/event", payload);
        return ok(created, "Event created.");
      }),
  );
}