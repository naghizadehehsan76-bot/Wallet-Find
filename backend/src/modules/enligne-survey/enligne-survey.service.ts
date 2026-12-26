import { createHmac, timingSafeEqual } from "node:crypto";

export type EnligneInventoryType = "surveys" | "offers" | "all";

export type EnligneSurveyConfig = {
  apiKey: string;
  placementId: string;
  respondentIdSecret: string;
};

export class EnligneSurveyIntegrationError extends Error {
  constructor(
    public readonly code: string,
    public readonly upstreamStatus?: number,
  ) {
    super(code);
    this.name = "EnligneSurveyIntegrationError";
  }
}

export function readEnligneSurveyConfig(
  env: NodeJS.ProcessEnv = process.env,
): EnligneSurveyConfig {
  const apiKey = env.ENLIGNE_SURVEY_API_KEY?.trim();
  const placementId = env.ENLIGNE_SURVEY_PLACEMENT_ID?.trim();
  const respondentIdSecret = env.JWT_SECRET?.trim();

  if (!apiKey) throw new EnligneSurveyIntegrationError("API_KEY_NOT_CONFIGURED");
  if (!placementId) throw new EnligneSurveyIntegrationError("PLACEMENT_NOT_CONFIGURED");
  if (!respondentIdSecret) throw new EnligneSurveyIntegrationError("RESPONDENT_ID_SECRET_NOT_CONFIGURED");

  return { apiKey, placementId, respondentIdSecret };
}

/**
 * Produces a stable, opaque respondent identifier. The platform's internal
 * user ID is never sent to Enligne Survey.
 */
export function createEnligneRespondentId(userId: string, secret: string): string {
  const normalizedUserId = userId.trim();
  if (!normalizedUserId || normalizedUserId.length > 200) {
    throw new EnligneSurveyIntegrationError("INVALID_RESPONDENT_ID");
  }

  const digest = createHmac("sha256", secret)
    .update("wallet-find:enligne-survey:respondent:v1:")
    .update(normalizedUserId)
    .digest("hex");

  return `wf_${digest}`;
}

export type EnligneFeedRequest = {
  type: EnligneInventoryType;
  limit: number;
  userId?: string;
};

export async function fetchEnligneSurveyFeed(
  input: EnligneFeedRequest,
  config: EnligneSurveyConfig = readEnligneSurveyConfig(),
  fetcher: typeof fetch = fetch,
): Promise<unknown> {
  if (!["surveys", "offers", "all"].includes(input.type)) {
    throw new EnligneSurveyIntegrationError("INVALID_INVENTORY_TYPE");
  }
  if (!Number.isInteger(input.limit) || input.limit < 1 || input.limit > 100) {
    throw new EnligneSurveyIntegrationError("INVALID_FEED_LIMIT");
  }

  const url = new URL("https://enlignesurvey.com/api/feed/v2");
  url.searchParams.set("placement_id", config.placementId);
  url.searchParams.set("type", input.type === "surveys" ? "survey" : input.type === "offers" ? "offer" : "all");
  url.searchParams.set("limit", String(input.limit));

  if (input.userId) {
    url.searchParams.set(
      "user_id",
      createEnligneRespondentId(input.userId, config.respondentIdSecret),
    );
  }

  let response: Response;
  try {
    response = await fetcher(url, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new EnligneSurveyIntegrationError("UPSTREAM_UNAVAILABLE");
  }

  if (!response.ok) {
    throw new EnligneSurveyIntegrationError("UPSTREAM_REQUEST_FAILED", response.status);
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new EnligneSurveyIntegrationError("UPSTREAM_INVALID_JSON");
  }

  if (!payload || typeof payload !== "object") {
    throw new EnligneSurveyIntegrationError("UPSTREAM_INVALID_RESPONSE");
  }

  return payload;
}

function readText(
  input: Record<string, unknown>,
  names: string[],
  maxLength = 255,
): string | null {
  for (const name of names) {
    const value = input[name];
    if (typeof value === "string" && value.trim()) {
      const normalized = value.trim();
      return normalized.length <= maxLength ? normalized : null;
    }
    if (typeof value === "number" && Number.isFinite(value)) {
      return String(value);
    }
  }
  return null;
}

function readMoney(input: Record<string, unknown>, names: string[]): string | null {
  const value = readText(input, names, 40);
  if (value === null) return null;
  if (!/^(?:0|[1-9]\d{0,11})(?:\.\d{1,8})?$/.test(value)) {
    throw new EnligneSurveyIntegrationError("INVALID_POSTBACK_AMOUNT");
  }
  return value;
}

/**
 * Supports both the legacy panel callback names and the newer publisher
 * macros documented by Enligne Survey. IP addresses are intentionally ignored.
 */
export function normalizeEnligneSurveyPostback(
  input: Record<string, unknown>,
) {
  const transactionId = readText(input, ["tx_id", "txn_id", "txn", "transaction_id", "transactionId"], 160);
  const respondentId = readText(
    input,
    ["p1", "respid", "respondent_id", "respondentId", "user_id", "aff_sub"],
    200,
  );
  const surveyStatus = readText(
    input,
    ["status", "survey_status", "goal_value", "event", "surveyStatus"],
    100,
  );

  if (!transactionId) throw new EnligneSurveyIntegrationError("POSTBACK_TRANSACTION_ID_REQUIRED");
  if (!respondentId) throw new EnligneSurveyIntegrationError("POSTBACK_RESPONDENT_ID_REQUIRED");
  if (!surveyStatus) throw new EnligneSurveyIntegrationError("POSTBACK_STATUS_REQUIRED");

  return {
    transactionId,
    respondentId,
    surveyStatus,
    campaignId: readText(input, ["campaign", "camp_id", "campaign_id", "campaignId"], 160),
    placementId: readText(input, ["placement", "p_id", "placement_id", "placementId"], 160),
    supplierId: readText(input, ["supplier", "sid", "supplier_id", "supplierId"], 160),
    countryIso: readText(input, ["country_iso", "country", "countryIso"], 8),
    supplierCommissionUsd: readMoney(input, ["payout_usd", "payout", "supp_payout", "supplier_commission", "supplierCommission"]),
    respondentCommission: readMoney(input, ["reward", "resp_payout", "respondent_commission", "respondentCommission"]),
    affiliateSub: readText(input, ["aff_sub", "source", "affSubId"], 255),
    offerName: readText(input, ["offer_name", "offerName"], 255),
  };
}

export function isValidEnlignePostbackToken(
  providedToken: string,
  expectedToken: string | undefined,
): boolean {
  if (!expectedToken || !providedToken) return false;
  const provided = Buffer.from(providedToken);
  const expected = Buffer.from(expectedToken);
  return provided.length === expected.length && timingSafeEqual(provided, expected);
}
