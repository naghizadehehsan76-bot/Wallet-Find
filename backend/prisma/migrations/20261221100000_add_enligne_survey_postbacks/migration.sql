-- Store Enligne Survey callback events for reconciliation only.
-- This table never changes Wallet-Find user balances or prize accounting.
CREATE TABLE "enligne_survey_postbacks" (
    "id" TEXT NOT NULL,
    "transactionId" TEXT NOT NULL,
    "respondentId" TEXT NOT NULL,
    "surveyStatus" TEXT NOT NULL,
    "campaignId" TEXT,
    "placementId" TEXT,
    "supplierId" TEXT,
    "countryIso" TEXT,
    "supplierCommissionUsd" DECIMAL(20,8),
    "respondentCommission" DECIMAL(20,8),
    "affiliateSub" TEXT,
    "offerName" TEXT,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "enligne_survey_postbacks_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "enligne_survey_postbacks_transactionId_surveyStatus_key"
    ON "enligne_survey_postbacks"("transactionId", "surveyStatus");

CREATE INDEX "enligne_survey_postbacks_respondentId_receivedAt_idx"
    ON "enligne_survey_postbacks"("respondentId", "receivedAt");

CREATE INDEX "enligne_survey_postbacks_receivedAt_idx"
    ON "enligne_survey_postbacks"("receivedAt");
