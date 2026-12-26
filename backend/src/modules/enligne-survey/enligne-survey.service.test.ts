import assert from "node:assert/strict";
import test from "node:test";
import {
  createEnligneRespondentId,
  fetchEnligneSurveyFeed,
  isValidEnlignePostbackToken,
  normalizeEnligneSurveyPostback,
  type EnligneSurveyConfig,
} from "./enligne-survey.service.js";

const config: EnligneSurveyConfig = {
  apiKey: "test-api-key",
  placementId: "plc_test_123",
  respondentIdSecret: "test-jwt-secret",
};

test("respondent IDs are stable and do not reveal internal user IDs", () => {
  const first = createEnligneRespondentId("internal-user-123", config.respondentIdSecret);
  const second = createEnligneRespondentId("internal-user-123", config.respondentIdSecret);
  const different = createEnligneRespondentId("another-user", config.respondentIdSecret);

  assert.equal(first, second);
  assert.notEqual(first, different);
  assert.ok(first.startsWith("wf_"));
  assert.ok(!first.includes("internal-user-123"));
});

test("feed requests use Bearer authentication and the configured placement", async () => {
  const capture: { requestedUrl?: URL } = {};
  let authorization = "";

  const payload = { data: [{ id: "survey-1", payout: "0.5" }] };
  const fetcher: typeof fetch = async (input, init) => {
    capture.requestedUrl = new URL(String(input));
    authorization = new Headers(init?.headers).get("Authorization") ?? "";
    return new Response(JSON.stringify(payload), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  };

  const result = await fetchEnligneSurveyFeed(
    { type: "surveys", limit: 12 },
    config,
    fetcher,
  );

  assert.deepEqual(result, payload);
  assert.ok(capture.requestedUrl);
  assert.equal(capture.requestedUrl.searchParams.get("placement_id"), config.placementId);
  assert.equal(capture.requestedUrl.searchParams.get("type"), "surveys");
  assert.equal(capture.requestedUrl.searchParams.get("limit"), "12");
  assert.equal(authorization, "Bearer test-api-key");
});

test("feed requests can pass an opaque respondent ID when needed", async () => {
  const capture: { requestedUrl?: URL } = {};
  const fetcher: typeof fetch = async (input) => {
    capture.requestedUrl = new URL(String(input));
    return new Response(JSON.stringify({ items: [] }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  };

  await fetchEnligneSurveyFeed(
    { type: "all", limit: 20, userId: "internal-user-123" },
    config,
    fetcher,
  );

  assert.ok(capture.requestedUrl);
  const respondentId = capture.requestedUrl.searchParams.get("user_id");
  assert.ok(respondentId?.startsWith("wf_"));
  assert.ok(!respondentId?.includes("internal-user-123"));
});

test("feed service rejects missing provider responses", async () => {
  const fetcher: typeof fetch = async () => new Response("upstream unavailable", { status: 503 });
  await assert.rejects(
    () => fetchEnligneSurveyFeed({ type: "all", limit: 20 }, config, fetcher),
    /UPSTREAM_REQUEST_FAILED/,
  );
});

test("postback normalizer supports documented legacy callback field names", () => {
  const event = normalizeEnligneSurveyPostback({
    camp_id: "campaign-1",
    p_id: "placement-1",
    sid: "supplier-1",
    respid: "respondent-1",
    status: "1",
    country: "DE",
    txn: "transaction-1",
    supp_payout: "1.25",
    resp_payout: "0.25",
    aff_sub: "wf-click-1",
    offer_name: "Survey",
    ip: "192.0.2.1",
  });

  assert.equal(event.transactionId, "transaction-1");
  assert.equal(event.respondentId, "respondent-1");
  assert.equal(event.surveyStatus, "1");
  assert.equal(event.supplierCommissionUsd, "1.25");
  assert.equal(event.respondentCommission, "0.25");
  assert.equal(event.countryIso, "DE");
  assert.equal(event.affiliateSub, "wf-click-1");
  assert.equal("ip" in event, false);
});

test("postback normalizer supports current publisher macros", () => {
  const event = normalizeEnligneSurveyPostback({
    p1: "wallet-find-click-1",
    txn_id: "transaction-2",
    goal_value: "survey_completed",
    payout_usd: "0.70",
  });

  assert.equal(event.respondentId, "wallet-find-click-1");
  assert.equal(event.transactionId, "transaction-2");
  assert.equal(event.surveyStatus, "survey_completed");
  assert.equal(event.supplierCommissionUsd, "0.70");
});

test("postback normalizer preserves completed and screened-out event states", () => {
  const completed = normalizeEnligneSurveyPostback({
    respid: "respondent-completed",
    txn: "transaction-completed",
    status: "1",
  });
  const screenedOut = normalizeEnligneSurveyPostback({
    respid: "respondent-screened-out",
    txn: "transaction-screened-out",
    status: "0",
  });

  assert.equal(completed.surveyStatus, "1");
  assert.equal(screenedOut.surveyStatus, "0");
});

test("postback normalizer rejects events without stable transaction attribution", () => {
  assert.throws(
    () => normalizeEnligneSurveyPostback({ respid: "respondent-1", status: "1" }),
    /POSTBACK_TRANSACTION_ID_REQUIRED/,
  );
});

test("postback amount must be a non-negative decimal", () => {
  assert.throws(
    () => normalizeEnligneSurveyPostback({
      respid: "respondent-1",
      status: "1",
      txn: "transaction-1",
      supp_payout: "-1",
    }),
    /INVALID_POSTBACK_AMOUNT/,
  );
});

test("postback token comparison rejects missing or incorrect credentials", () => {
  assert.equal(isValidEnlignePostbackToken("secret", "secret"), true);
  assert.equal(isValidEnlignePostbackToken("wrong", "secret"), false);
  assert.equal(isValidEnlignePostbackToken("secret", undefined), false);
});


test("normalizes the current Enligne publisher postback fields", () => {
  const event = normalizeEnligneSurveyPostback({
    user_id: "wf_opaque_respondent",
    tx_id: "tx-current-001",
    status: "1",
    payout: "1.25",
    reward: "75",
    campaign: "campaign-1",
    placement: "88",
    supplier: "supplier-1",
    country: "DE",
    offer_name: "Consumer survey",
  });

  assert.equal(event.transactionId, "tx-current-001");
  assert.equal(event.respondentId, "wf_opaque_respondent");
  assert.equal(event.surveyStatus, "1");
  assert.equal(event.supplierCommissionUsd, "1.25");
  assert.equal(event.respondentCommission, "75");
  assert.equal(event.campaignId, "campaign-1");
  assert.equal(event.placementId, "88");
  assert.equal(event.supplierId, "supplier-1");
  assert.equal(event.countryIso, "DE");
});
