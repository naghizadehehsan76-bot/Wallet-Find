import type { Request, Response } from "express";
import prisma from "../../config/prisma.js";
import { Prisma } from "../../generated/prisma/client.js";
import {
  EnligneSurveyIntegrationError,
  fetchEnligneSurveyFeed,
  isValidEnlignePostbackToken,
  normalizeEnligneSurveyPostback,
} from "./enligne-survey.service.js";

function getFeedType(value: unknown): "surveys" | "offers" | "all" | null {
  if (value === undefined) return "all";
  return value === "surveys" || value === "offers" || value === "all" ? value : null;
}

function getFeedLimit(value: unknown): number | null {
  if (value === undefined) return 20;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 1 && parsed <= 100 ? parsed : null;
}

export async function getEnligneSurveyFeedHandler(req: Request, res: Response) {
  const type = getFeedType(req.query.type);
  const limit = getFeedLimit(req.query.limit);

  if (!type) {
    return res.status(400).json({ success: false, error: "INVALID_INVENTORY_TYPE" });
  }
  if (limit === null) {
    return res.status(400).json({ success: false, error: "INVALID_FEED_LIMIT" });
  }

  try {
    const data = await fetchEnligneSurveyFeed({ type, limit });
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).json({
      success: true,
      data,
      meta: { type, limit, source: "enligne-survey-api-v2" },
    });
  } catch (error) {
    if (error instanceof EnligneSurveyIntegrationError) {
      const status = error.code === "UPSTREAM_REQUEST_FAILED" || error.code === "UPSTREAM_UNAVAILABLE"
        ? 502
        : error.code.endsWith("_NOT_CONFIGURED")
          ? 503
          : 400;
      return res.status(status).json({ success: false, error: error.code });
    }
    console.error("Enligne Survey feed request failed");
    return res.status(502).json({ success: false, error: "ENLIGNE_FEED_FAILED" });
  }
}

function collectPostbackFields(req: Request): Record<string, unknown> {
  const query = req.query as Record<string, unknown>;
  const body = req.body && typeof req.body === "object" && !Array.isArray(req.body)
    ? req.body as Record<string, unknown>
    : {};
  return { ...query, ...body };
}

function sameDecimalValue(
  existing: Prisma.Decimal | null,
  incoming: string | null,
): boolean {
  if (existing === null) return incoming === null;
  if (incoming === null) return false;
  return existing.eq(new Prisma.Decimal(incoming));
}

function isUniqueConstraintError(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

export async function receiveEnligneSurveyPostbackHandler(req: Request, res: Response) {
  const expectedToken = process.env.ENLIGNE_SURVEY_POSTBACK_TOKEN;
  const providedToken = typeof req.params.token === "string" ? req.params.token : "";

  if (!isValidEnlignePostbackToken(providedToken, expectedToken)) {
    return res.status(401).json({ success: false, error: "POSTBACK_UNAUTHORIZED" });
  }

  let event: ReturnType<typeof normalizeEnligneSurveyPostback>;
  try {
    event = normalizeEnligneSurveyPostback(collectPostbackFields(req));
  } catch (error) {
    if (error instanceof EnligneSurveyIntegrationError) {
      return res.status(400).json({ success: false, error: error.code });
    }
    return res.status(400).json({ success: false, error: "INVALID_POSTBACK" });
  }

  try {
    await prisma.enligneSurveyPostback.create({
      data: {
        ...event,
        supplierCommissionUsd: event.supplierCommissionUsd === null
          ? null
          : new Prisma.Decimal(event.supplierCommissionUsd),
        respondentCommission: event.respondentCommission === null
          ? null
          : new Prisma.Decimal(event.respondentCommission),
      },
    });

    return res.status(200).json({ success: true, received: true, duplicate: false });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      const existing = await prisma.enligneSurveyPostback.findUnique({
        where: {
          transactionId_surveyStatus: {
            transactionId: event.transactionId,
            surveyStatus: event.surveyStatus,
          },
        },
        select: {
          respondentId: true,
          supplierCommissionUsd: true,
          respondentCommission: true,
        },
      });

      const sameEvent = existing &&
        existing.respondentId === event.respondentId &&
        sameDecimalValue(existing.supplierCommissionUsd, event.supplierCommissionUsd) &&
        sameDecimalValue(existing.respondentCommission, event.respondentCommission);

      if (sameEvent) {
        return res.status(200).json({ success: true, received: true, duplicate: true });
      }
      return res.status(409).json({ success: false, error: "POSTBACK_TRANSACTION_CONFLICT" });
    }

    console.error("Enligne Survey postback persistence failed");
    return res.status(503).json({ success: false, error: "POSTBACK_TEMPORARILY_UNAVAILABLE" });
  }
}
