import type { Request, Response } from "express";
import prisma from "../../config/prisma.js";
import type { AuthenticatedRequest } from "../../middleware/auth.middleware.js";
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

  const userId = (req as AuthenticatedRequest).user?.userId;
  if (!userId) return res.status(401).json({ success: false, error: "AUTHENTICATION_REQUIRED" });

  try {
    const data = await fetchEnligneSurveyFeed({ type, limit, userId });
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


function isCompletionStatus(status: string): boolean {
  return status === "1" || status.toLowerCase() === "survey_completed";
}
function isReversalStatus(status: string): boolean {
  return status === "2" || status.toLowerCase() === "reversed";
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
    await prisma.$transaction(async (tx) => {
      await tx.$queryRawUnsafe("SELECT 1::int AS locked FROM (SELECT pg_advisory_xact_lock(hashtext($1))) AS advisory_lock", "enligne-survey:" + event.transactionId);
      await tx.enligneSurveyPostback.create({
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

      const amount = event.supplierCommissionUsd === null
        ? null
        : new Prisma.Decimal(event.supplierCommissionUsd);

      if (isCompletionStatus(event.surveyStatus)) {
        const earlierReversal = await tx.enligneSurveyPostback.findFirst({
          where: { transactionId: event.transactionId, surveyStatus: { in: ["2", "reversed"] } },
          select: { respondentId: true },
        });
        const validAmount = amount !== null && amount.gt(0);
        const canPost = !earlierReversal && validAmount;
        await tx.enligneSurveyAccountingEntry.create({
          data: {
            referenceKey: "enligne:" + event.transactionId + ":completion",
            transactionId: event.transactionId,
            entryType: "REVENUE_ACCRUAL",
            status: canPost ? "POSTED" : "REVIEW_REQUIRED",
            amountUsd: canPost ? amount : null,
            debitAccount: canPost ? "ENLIGNE_RECEIVABLE" : null,
            creditAccount: canPost ? "PUBLISHER_REVENUE" : null,
            respondentId: event.respondentId,
            campaignId: event.campaignId,
            placementId: event.placementId,
            countryIso: event.countryIso,
            offerName: event.offerName,
            note: canPost
              ? "Enligne verified completion; supplier commission accrued in USD."
              : earlierReversal
                ? "Completion arrived after a reversal; held for manual reconciliation."
                : "Completion has no positive supplier payout; held for reconciliation.",
          },
        });
      } else if (isReversalStatus(event.surveyStatus)) {
        const completion = await tx.enligneSurveyPostback.findFirst({
          where: { transactionId: event.transactionId, surveyStatus: { in: ["1", "survey_completed"] } },
          select: { respondentId: true },
        });
        const original = await tx.enligneSurveyAccountingEntry.findUnique({
          where: { referenceKey: "enligne:" + event.transactionId + ":completion" },
        });
        const matched = Boolean(
          completion &&
          completion.respondentId === event.respondentId &&
          original &&
          original.status === "POSTED" &&
          original.amountUsd &&
          original.amountUsd.gt(0),
        );
        await tx.enligneSurveyAccountingEntry.create({
          data: {
            referenceKey: "enligne:" + event.transactionId + ":reversal",
            transactionId: event.transactionId,
            entryType: "REVENUE_REVERSAL",
            status: matched ? "POSTED" : "REVIEW_REQUIRED",
            amountUsd: matched ? original!.amountUsd : null,
            debitAccount: matched ? "PUBLISHER_REVENUE" : null,
            creditAccount: matched ? "ENLIGNE_RECEIVABLE" : null,
            respondentId: event.respondentId,
            campaignId: event.campaignId,
            placementId: event.placementId,
            countryIso: event.countryIso,
            offerName: event.offerName,
            note: matched
              ? "Enligne reversal; original supplier revenue accrual reversed."
              : "Reversal has no matching posted completion; held for manual reconciliation.",
          },
        });
      } else if (event.surveyStatus !== "0") {
        await tx.enligneSurveyAccountingEntry.create({
          data: {
            referenceKey: "enligne:" + event.transactionId + ":unclassified:" + event.surveyStatus,
            transactionId: event.transactionId,
            entryType: "UNCLASSIFIED_EVENT",
            status: "REVIEW_REQUIRED",
            amountUsd: null,
            debitAccount: null,
            creditAccount: null,
            respondentId: event.respondentId,
            campaignId: event.campaignId,
            placementId: event.placementId,
            countryIso: event.countryIso,
            offerName: event.offerName,
            note: "Unrecognized Enligne status; no revenue was posted.",
          },
        });
      }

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

export async function getEnligneSurveyAdminReportHandler(_req: Request, res: Response) {
  try {
    const [
      callbackCount,
      completionCount,
      reversalCount,
      screenedOutCount,
      reviewRequiredCount,
      revenue,
      reversedRevenue,
      recentPostbacks,
      recentAccountingEntries,
    ] = await Promise.all([
      prisma.enligneSurveyPostback.count(),
      prisma.enligneSurveyPostback.count({ where: { surveyStatus: { in: ["1", "survey_completed"] } } }),
      prisma.enligneSurveyPostback.count({ where: { surveyStatus: { in: ["2", "reversed"] } } }),
      prisma.enligneSurveyPostback.count({ where: { surveyStatus: "0" } }),
      prisma.enligneSurveyAccountingEntry.count({ where: { status: "REVIEW_REQUIRED" } }),
      prisma.enligneSurveyAccountingEntry.aggregate({
        where: { status: "POSTED", entryType: "REVENUE_ACCRUAL" },
        _sum: { amountUsd: true },
      }),
      prisma.enligneSurveyAccountingEntry.aggregate({
        where: { status: "POSTED", entryType: "REVENUE_REVERSAL" },
        _sum: { amountUsd: true },
      }),
      prisma.enligneSurveyPostback.findMany({
        orderBy: { receivedAt: "desc" },
        take: 50,
        select: {
          transactionId: true,
          respondentId: true,
          surveyStatus: true,
          campaignId: true,
          placementId: true,
          countryIso: true,
          supplierCommissionUsd: true,
          respondentCommission: true,
          offerName: true,
          receivedAt: true,
        },
      }),
      prisma.enligneSurveyAccountingEntry.findMany({
        orderBy: { createdAt: "desc" },
        take: 50,
        select: {
          referenceKey: true,
          transactionId: true,
          entryType: true,
          status: true,
          amountUsd: true,
          countryIso: true,
          offerName: true,
          debitAccount: true,
          creditAccount: true,
          note: true,
          createdAt: true,
        },
      }),
    ]);

    res.setHeader("Cache-Control", "no-store");
    return res.status(200).json({
      success: true,
      data: {
        configuration: {
          apiKeyConfigured: Boolean(process.env.ENLIGNE_SURVEY_API_KEY?.trim()),
          placementConfigured: Boolean(process.env.ENLIGNE_SURVEY_PLACEMENT_ID?.trim()),
          postbackConfigured: Boolean(process.env.ENLIGNE_SURVEY_POSTBACK_TOKEN?.trim()),
          placementId: process.env.ENLIGNE_SURVEY_PLACEMENT_ID?.trim() || null,
        },
        summary: {
          callbackCount,
          completionCount,
          reversalCount,
          screenedOutCount,
          reviewRequiredCount,
          netSupplierRevenueUsd: (revenue._sum.amountUsd ?? new Prisma.Decimal(0)).minus(reversedRevenue._sum.amountUsd ?? new Prisma.Decimal(0)).toFixed(8),
        },
        recentPostbacks: recentPostbacks.map((row) => ({
          ...row,
          supplierCommissionUsd: row.supplierCommissionUsd?.toFixed(8) ?? null,
          respondentCommission: row.respondentCommission?.toFixed(8) ?? null,
        })),
        recentAccountingEntries: recentAccountingEntries.map((row) => ({
          ...row,
          amountUsd: row.amountUsd?.toFixed(8) ?? null,
        })),
      },
    });
  } catch {
    console.error("Enligne Survey admin report query failed");
    return res.status(503).json({ success: false, error: "ENLIGNE_REPORT_UNAVAILABLE" });
  }
}
