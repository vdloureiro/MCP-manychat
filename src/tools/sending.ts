import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { ManyChatClient, handleApiError } from "../client.js";

const SendFlowSchema = z.object({
  subscriber_id: z.string().describe("ManyChat subscriber ID"),
  flow_ns: z.string().describe("Flow namespace/ID to trigger (from manychat_list_flows)"),
});

// --- Button schemas ---
const UrlButtonSchema = z.object({
  type: z.literal("url"),
  caption: z.string().describe("Button label"),
  url: z.string().describe("URL to open"),
  webview_size: z.enum(["full", "medium", "compact"]).optional().describe("Webview size: full (100%), medium (75%), compact (50%)"),
});

const CallButtonSchema = z.object({
  type: z.literal("call"),
  caption: z.string().describe("Button label"),
  phone: z.string().describe("Phone number, e.g. +55 11 99999-9999"),
});

const FlowButtonSchema = z.object({
  type: z.literal("flow"),
  caption: z.string().describe("Button label"),
  target: z.string().describe("Flow namespace/ID to redirect to"),
});

const DynamicBlockButtonSchema = z.object({
  type: z.literal("dynamic_block_callback"),
  caption: z.string().describe("Button label"),
  url: z.string().describe("HTTPS URL for dynamic content callback"),
  method: z.enum(["post", "get"]).optional(),
  headers: z.record(z.string()).optional(),
  payload: z.record(z.unknown()).optional(),
});

const ButtonSchema = z.discriminatedUnion("type", [
  UrlButtonSchema,
  CallButtonSchema,
  FlowButtonSchema,
  DynamicBlockButtonSchema,
]);

// --- Message schemas ---
const TextMessageSchema = z.object({
  type: z.literal("text"),
  text: z.string().describe("Message text content"),
  buttons: z.array(ButtonSchema).optional().describe("Optional buttons (max 3)"),
});

const ImageMessageSchema = z.object({
  type: z.literal("image"),
  url: z.string().describe("Image URL (JPG, PNG, GIF)"),
  buttons: z.array(ButtonSchema).optional(),
});

const VideoMessageSchema = z.object({
  type: z.literal("video"),
  url: z.string().describe("Video URL (max 25MB)"),
  buttons: z.array(ButtonSchema).optional(),
});

const AudioMessageSchema = z.object({
  type: z.literal("audio"),
  url: z.string().describe("Audio URL (max 25MB)"),
});

const FileMessageSchema = z.object({
  type: z.literal("file"),
  url: z.string().describe("File URL (max 25MB)"),
});

const CardElementSchema = z.object({
  title: z.string().describe("Card title"),
  subtitle: z.string().optional().describe("Card subtitle"),
  image_url: z.string().optional().describe("Card image URL"),
  action_url: z.string().optional().describe("URL when card is tapped"),
  buttons: z.array(ButtonSchema).optional().describe("Card buttons (max 3)"),
});

const CardsMessageSchema = z.object({
  type: z.literal("cards"),
  elements: z.array(CardElementSchema).min(1).max(10).describe("Gallery cards (1-10)"),
  image_aspect_ratio: z.enum(["horizontal", "square"]).optional().describe("Image aspect ratio"),
});

const MessageSchema = z.discriminatedUnion("type", [
  TextMessageSchema,
  ImageMessageSchema,
  VideoMessageSchema,
  AudioMessageSchema,
  FileMessageSchema,
  CardsMessageSchema,
]);

// --- Quick Reply schemas ---
const FlowQuickReplySchema = z.object({
  type: z.literal("flow"),
  caption: z.string().describe("Quick reply label"),
  target: z.string().describe("Flow namespace/ID"),
});

const DynamicBlockQuickReplySchema = z.object({
  type: z.literal("dynamic_block_callback"),
  caption: z.string().describe("Quick reply label"),
  url: z.string().describe("HTTPS callback URL"),
  method: z.enum(["post", "get"]).optional(),
  headers: z.record(z.string()).optional(),
  payload: z.record(z.unknown()).optional(),
});

const QuickReplySchema = z.discriminatedUnion("type", [
  FlowQuickReplySchema,
  DynamicBlockQuickReplySchema,
]);

// --- Action schemas ---
const AddTagActionSchema = z.object({
  action: z.literal("add_tag"),
  tag_name: z.string().describe("Tag name (must exist)"),
});

const RemoveTagActionSchema = z.object({
  action: z.literal("remove_tag"),
  tag_name: z.string().describe("Tag name (must exist)"),
});

const SetFieldActionSchema = z.object({
  action: z.literal("set_field_value"),
  field_name: z.string().describe("Custom field name"),
  value: z.union([z.string(), z.number(), z.boolean()]).describe("Field value"),
});

const UnsetFieldActionSchema = z.object({
  action: z.literal("unset_field_value"),
  field_name: z.string().describe("Custom field name to clear"),
});

const ActionSchema = z.discriminatedUnion("action", [
  AddTagActionSchema,
  RemoveTagActionSchema,
  SetFieldActionSchema,
  UnsetFieldActionSchema,
]);

// --- External message callback ---
const ExternalCallbackSchema = z.object({
  url: z.string().describe("HTTPS callback URL to capture subscriber's next message"),
  method: z.enum(["post", "get"]).optional(),
  headers: z.record(z.string()).optional(),
  payload: z.record(z.unknown()).optional(),
  timeout: z.number().optional().describe("Timeout in seconds (max 86400 = 1 day)"),
});

// --- Main sendContent schema ---
const SendContentSchema = z.object({
  subscriber_id: z.string().describe("ManyChat subscriber ID"),
  channel: z.enum(["instagram", "whatsapp", "messenger"]).describe("Channel to send the message through"),
  messages: z.array(MessageSchema).min(1).max(10).describe("Array of messages to send (max 10)"),
  actions: z.array(ActionSchema).optional().describe("Actions to perform (add/remove tags, set fields)"),
  quick_replies: z.array(QuickReplySchema).optional().describe("Quick reply buttons (max 11)"),
  external_message_callback: ExternalCallbackSchema.optional().describe("Callback to capture the subscriber's next reply"),
  message_tag: z.string().optional().describe("Message tag for sending outside 24h window (e.g. ACCOUNT_UPDATE, CONFIRMED_EVENT_UPDATE)"),
});

// --- Send text shortcut ---
const SendTextSchema = z.object({
  subscriber_id: z.string().describe("ManyChat subscriber ID"),
  channel: z.enum(["instagram", "whatsapp", "messenger"]).describe("Channel to send through"),
  text: z.string().describe("Text message to send"),
  buttons: z.array(ButtonSchema).optional().describe("Optional buttons"),
  quick_replies: z.array(QuickReplySchema).optional().describe("Optional quick replies"),
  tag_names: z.array(z.string()).optional().describe("Tags to apply after sending"),
  message_tag: z.string().optional().describe("Message tag for sending outside 24h window"),
});

// --- Send sequence (multi-step) ---
const SequenceStepSchema = z.object({
  messages: z.array(MessageSchema).min(1).max(10).describe("Messages for this step"),
  actions: z.array(ActionSchema).optional().describe("Actions for this step"),
  quick_replies: z.array(QuickReplySchema).optional().describe("Quick replies for this step"),
  delay_seconds: z.number().optional().describe("Delay in seconds before sending this step (0 = immediate)"),
});

const SendSequenceSchema = z.object({
  subscriber_id: z.string().describe("ManyChat subscriber ID"),
  channel: z.enum(["instagram", "whatsapp", "messenger"]).describe("Channel to send through"),
  steps: z.array(SequenceStepSchema).min(1).describe("Sequence of message steps to send in order"),
  message_tag: z.string().optional().describe("Message tag for sending outside 24h window"),
});

export function registerSendingTools(
  server: McpServer,
  client: ManyChatClient
) {
  // --- Original: Send Flow ---
  server.registerTool(
    "manychat_send_flow",
    {
      title: "Send Flow",
      description:
        "Trigger a specific flow for a subscriber. Use manychat_list_flows to get flow IDs first.",
      inputSchema: SendFlowSchema,
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async (params) => {
      try {
        const data = await client.post("/fb/sending/sendFlow", {
          subscriber_id: params.subscriber_id,
          flow_ns: params.flow_ns,
        });
        return {
          content: [
            {
              type: "text" as const,
              text: JSON.stringify(data ?? { success: true }, null, 2),
            },
          ],
        };
      } catch (error) {
        return {
          content: [
            { type: "text" as const, text: handleApiError(error) },
          ],
        };
      }
    }
  );

  // --- New: Send Content (full power) ---
  server.registerTool(
    "manychat_send_content",
    {
      title: "Send Content",
      description:
        "Send rich messages to a subscriber with full control: text, images, videos, audio, files, gallery cards, buttons (URL, call, flow), quick replies, actions (tag, set field), and external callbacks. Supports Instagram, WhatsApp, and Messenger channels. Max 10 messages per call. Note: Instagram/WhatsApp have a 24h messaging window - subscriber must have interacted recently.",
      inputSchema: SendContentSchema,
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async (params) => {
      try {
        const contentPayload: Record<string, unknown> = {
          type: params.channel === "messenger" ? undefined : params.channel,
          messages: params.messages,
        };

        if (params.actions && params.actions.length > 0) {
          contentPayload.actions = params.actions;
        }
        if (params.quick_replies && params.quick_replies.length > 0) {
          contentPayload.quick_replies = params.quick_replies;
        }
        if (params.external_message_callback) {
          contentPayload.external_message_callback = params.external_message_callback;
        }

        // Remove undefined keys
        Object.keys(contentPayload).forEach((key) => {
          if (contentPayload[key] === undefined) delete contentPayload[key];
        });

        const body: Record<string, unknown> = {
          subscriber_id: params.subscriber_id,
          data: {
            version: "v2",
            content: contentPayload,
          },
        };

        if (params.message_tag) {
          body.message_tag = params.message_tag;
        }

        const data = await client.post("/fb/sending/sendContent", body);
        return {
          content: [
            {
              type: "text" as const,
              text: JSON.stringify(data ?? { success: true }, null, 2),
            },
          ],
        };
      } catch (error) {
        return {
          content: [
            { type: "text" as const, text: handleApiError(error) },
          ],
        };
      }
    }
  );

  // --- New: Send Text (shortcut) ---
  server.registerTool(
    "manychat_send_text",
    {
      title: "Send Text Message",
      description:
        "Quick shortcut to send a text message to a subscriber. Optionally include buttons, quick replies, and auto-tag. For more complex messages use manychat_send_content.",
      inputSchema: SendTextSchema,
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async (params) => {
      try {
        const message: Record<string, unknown> = {
          type: "text",
          text: params.text,
        };
        if (params.buttons && params.buttons.length > 0) {
          message.buttons = params.buttons;
        }

        const contentPayload: Record<string, unknown> = {
          messages: [message],
        };

        if (params.channel !== "messenger") {
          contentPayload.type = params.channel;
        }

        const actions: Array<Record<string, unknown>> = [];
        if (params.tag_names) {
          for (const tagName of params.tag_names) {
            actions.push({ action: "add_tag", tag_name: tagName });
          }
        }
        if (actions.length > 0) {
          contentPayload.actions = actions;
        }

        if (params.quick_replies && params.quick_replies.length > 0) {
          contentPayload.quick_replies = params.quick_replies;
        }

        const body: Record<string, unknown> = {
          subscriber_id: params.subscriber_id,
          data: {
            version: "v2",
            content: contentPayload,
          },
        };

        if (params.message_tag) {
          body.message_tag = params.message_tag;
        }

        const data = await client.post("/fb/sending/sendContent", body);
        return {
          content: [
            {
              type: "text" as const,
              text: JSON.stringify(data ?? { success: true }, null, 2),
            },
          ],
        };
      } catch (error) {
        return {
          content: [
            { type: "text" as const, text: handleApiError(error) },
          ],
        };
      }
    }
  );

  // --- New: Send Sequence (multi-step workflow) ---
  server.registerTool(
    "manychat_send_sequence",
    {
      title: "Send Message Sequence",
      description:
        "Send a multi-step message sequence to a subscriber, simulating a workflow. Each step can have its own messages, actions (tags, fields), quick replies, and an optional delay. Steps are sent in order. Use this to create automated conversation flows programmatically.",
      inputSchema: SendSequenceSchema,
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async (params) => {
      try {
        const results: Array<{ step: number; status: string }> = [];

        for (let i = 0; i < params.steps.length; i++) {
          const step = params.steps[i];

          // Apply delay if specified
          if (step.delay_seconds && step.delay_seconds > 0) {
            await new Promise((resolve) =>
              setTimeout(resolve, step.delay_seconds! * 1000)
            );
          }

          const contentPayload: Record<string, unknown> = {
            messages: step.messages,
          };

          if (params.channel !== "messenger") {
            contentPayload.type = params.channel;
          }

          if (step.actions && step.actions.length > 0) {
            contentPayload.actions = step.actions;
          }
          if (step.quick_replies && step.quick_replies.length > 0) {
            contentPayload.quick_replies = step.quick_replies;
          }

          const body: Record<string, unknown> = {
            subscriber_id: params.subscriber_id,
            data: {
              version: "v2",
              content: contentPayload,
            },
          };

          if (params.message_tag) {
            body.message_tag = params.message_tag;
          }

          try {
            await client.post("/fb/sending/sendContent", body);
            results.push({ step: i + 1, status: "sent" });
          } catch (stepError) {
            results.push({
              step: i + 1,
              status: `error: ${handleApiError(stepError)}`,
            });
          }
        }

        return {
          content: [
            {
              type: "text" as const,
              text: JSON.stringify(
                { success: true, steps_sent: results.length, results },
                null,
                2
              ),
            },
          ],
        };
      } catch (error) {
        return {
          content: [
            { type: "text" as const, text: handleApiError(error) },
          ],
        };
      }
    }
  );
}
