-- Separate business revenue ledger for Enligne Survey publisher commissions.
-- Amounts are USD accruals/reversals and never change user wallet balances.
CREATE TABLE "enligne_survey_accounting_entries" (
    "id" TEXT NOT NULL,
    "referenceKey" TEXT NOT NULL,
    "transactionId" TEXT NOT NULL,
    "entryType" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'POSTED',
    "amountUsd" DECIMAL(20,8),
    "debitAccount" TEXT,
    "creditAccount" TEXT,
    "respondentId" TEXT NOT NULL,
    "campaignId" TEXT,
    "placementId" TEXT,
    "countryIso" TEXT,
    "offerName" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "enligne_survey_accounting_entries_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "enligne_survey_accounting_entries_referenceKey_key"
    ON "enligne_survey_accounting_entries"("referenceKey");
CREATE INDEX "enligne_survey_accounting_entries_transactionId_createdAt_idx"
    ON "enligne_survey_accounting_entries"("transactionId", "createdAt");
CREATE INDEX "enligne_survey_accounting_entries_status_createdAt_idx"
    ON "enligne_survey_accounting_entries"("status", "createdAt");
CREATE INDEX "enligne_survey_accounting_entries_createdAt_idx"
    ON "enligne_survey_accounting_entries"("createdAt");
