import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  getAvailableDigestDates,
  getDeliverySettings,
  getSavedDigest,
  saveDeliverySettings,
} from "@/lib/db";
import { isSafePublicUrl } from "@/lib/ingest";
import { digestToMarkdown, formatDigestDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

const settingsSchema = z.object({
  discordWebhookUrl: z.string().trim().max(500).optional(),
  telegramBotToken: z.string().trim().max(200).optional(),
  telegramChatId: z.string().trim().max(100).optional(),
  emailTo: z.string().trim().max(200).optional(),
  resendApiKey: z.string().trim().max(200).optional(),
  customWebhookUrl: z.string().trim().max(500).optional(),
  scheduleTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
});

function maskSettings(s: ReturnType<typeof getDeliverySettings>) {
  return {
    ...s,
    telegramBotToken: s.telegramBotToken ? "••••••••" : "",
    resendApiKey: s.resendApiKey ? "••••••••" : "",
    hasTelegramToken: Boolean(s.telegramBotToken),
    hasResendKey: Boolean(s.resendApiKey),
  };
}

export async function GET() {
  try {
    return NextResponse.json({ settings: maskSettings(getDeliverySettings()) });
  } catch (err) {
    console.error("GET /api/digest/deliver error:", err);
    return NextResponse.json({ error: "Failed to load delivery settings" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = settingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid delivery settings." }, { status: 400 });
    }
    const current = getDeliverySettings();
    const patch = { ...parsed.data };
    // Avoid overwriting secrets with mask placeholder
    if (patch.telegramBotToken === "••••••••") delete patch.telegramBotToken;
    if (patch.resendApiKey === "••••••••") delete patch.resendApiKey;

    if (patch.discordWebhookUrl && !isSafePublicUrl(patch.discordWebhookUrl)) {
      return NextResponse.json({ error: "Discord webhook must be a public https URL." }, { status: 400 });
    }
    if (patch.customWebhookUrl && !isSafePublicUrl(patch.customWebhookUrl)) {
      return NextResponse.json({ error: "Custom webhook must be a public https URL." }, { status: 400 });
    }

    const updated = saveDeliverySettings({ ...current, ...patch });
    return NextResponse.json({ settings: maskSettings(updated) });
  } catch (err) {
    console.error("PATCH /api/digest/deliver error:", err);
    return NextResponse.json({ error: "Failed to save settings" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    let dateStr: string | undefined;
    try {
      const body = (await req.json()) as { date?: string };
      if (body?.date && /^\d{4}-\d{2}-\d{2}$/.test(body.date)) {
        dateStr = body.date;
      }
    } catch {
      // Allow empty POST body for cron delivery
    }

    const dates = getAvailableDigestDates();
    const targetDate = dateStr ?? dates[0] ?? new Date().toISOString().slice(0, 10);
    const digest = getSavedDigest(targetDate);
    if (!digest) {
      return NextResponse.json({ error: "No digest available yet. Refresh feeds first." }, { status: 404 });
    }

    const settings = getDeliverySettings();
    const results: Array<{ channel: string; ok: boolean; detail: string }> = [];

    // 1. Discord Webhook
    if (settings.discordWebhookUrl && isSafePublicUrl(settings.discordWebhookUrl)) {
      try {
        const res = await fetch(settings.discordWebhookUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            username: "Pulse News",
            embeds: [
              {
                title: `📰 ${digest.headline}`,
                description: `${digest.overview}\n\n${digest.articles
                  .slice(0, 6)
                  .map((a, i) => `**${i + 1}.** [${a.title}](${a.url}) — *${a.sourceName} (${a.category})*`)
                  .join("\n")}`,
                color: 2444507,
                footer: { text: `Pulse News Daily Digest · ${formatDigestDate(digest.date)}` },
              },
            ],
          }),
          signal: AbortSignal.timeout(10000),
        });
        results.push({
          channel: "Discord",
          ok: res.ok,
          detail: res.ok ? "Delivered" : `HTTP ${res.status}`,
        });
      } catch (e) {
        results.push({
          channel: "Discord",
          ok: false,
          detail: e instanceof Error ? e.message : "Failed",
        });
      }
    }

    // 2. Telegram Bot
    if (settings.telegramBotToken && settings.telegramChatId) {
      try {
        const text = `Pulse News — ${formatDigestDate(digest.date)}\n\n${digest.headline}\n${digest.overview}\n\n${digest.articles
          .slice(0, 6)
          .map((a, i) => `${i + 1}. ${a.title} (${a.sourceName})\n${a.url}`)
          .join("\n\n")}`;
        const res = await fetch(
          `https://api.telegram.org/bot${encodeURIComponent(settings.telegramBotToken)}/sendMessage`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              chat_id: settings.telegramChatId,
              text: text.slice(0, 4000),
              disable_web_page_preview: true,
            }),
            signal: AbortSignal.timeout(10000),
          }
        );
        results.push({
          channel: "Telegram",
          ok: res.ok,
          detail: res.ok ? "Delivered" : `HTTP ${res.status}`,
        });
      } catch (e) {
        results.push({
          channel: "Telegram",
          ok: false,
          detail: e instanceof Error ? e.message : "Failed",
        });
      }
    }

    // 3. Email via Resend API
    if (settings.resendApiKey && settings.emailTo) {
      try {
        const html = `<h2>${digest.headline}</h2><p>${digest.overview}</p><ol>${digest.articles
          .slice(0, 10)
          .map(
            (a) =>
              `<li style="margin-bottom:10px"><a href="${a.url}"><strong>${a.title}</strong></a><br><small>${a.sourceName} · ${a.category}</small><br>${a.summary}</li>`
          )
          .join("")}</ol>`;
        const res = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${settings.resendApiKey}`,
          },
          body: JSON.stringify({
            from: process.env.DIGEST_EMAIL_FROM?.trim() || "Pulse News <onboarding@resend.dev>",
            to: [settings.emailTo],
            subject: `Pulse News Digest: ${digest.headline}`,
            html,
          }),
          signal: AbortSignal.timeout(10000),
        });
        results.push({
          channel: "Email",
          ok: res.ok,
          detail: res.ok ? "Sent" : `HTTP ${res.status}`,
        });
      } catch (e) {
        results.push({
          channel: "Email",
          ok: false,
          detail: e instanceof Error ? e.message : "Failed",
        });
      }
    }

    // 4. Custom Webhook
    if (settings.customWebhookUrl && isSafePublicUrl(settings.customWebhookUrl)) {
      try {
        const res = await fetch(settings.customWebhookUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            date: digest.date,
            headline: digest.headline,
            overview: digest.overview,
            markdown: digestToMarkdown(digest),
            articles: digest.articles,
          }),
          signal: AbortSignal.timeout(10000),
        });
        results.push({
          channel: "Webhook",
          ok: res.ok,
          detail: res.ok ? "Delivered" : `HTTP ${res.status}`,
        });
      } catch (e) {
        results.push({
          channel: "Webhook",
          ok: false,
          detail: e instanceof Error ? e.message : "Failed",
        });
      }
    }

    if (results.length === 0) {
      return NextResponse.json(
        { error: "Configure at least one delivery channel (Discord, Telegram, Email, or Webhook) first." },
        { status: 400 }
      );
    }

    const okCount = results.filter((r) => r.ok).length;
    const statusText = results.map((r) => `${r.channel}: ${r.detail}`).join(" · ");
    saveDeliverySettings({
      lastDeliveredAt: new Date().toISOString(),
      lastDeliveryStatus: statusText,
    });

    return NextResponse.json({
      ok: okCount > 0,
      results,
      statusText,
      settings: maskSettings(getDeliverySettings()),
    });
  } catch (err) {
    console.error("POST /api/digest/deliver error:", err);
    return NextResponse.json({ error: "Digest delivery failed" }, { status: 500 });
  }
}
