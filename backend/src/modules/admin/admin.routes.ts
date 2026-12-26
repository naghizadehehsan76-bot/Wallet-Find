import { Router } from "express";

import {
  requireAuth,
  requireAdmin,
} from "../../middleware/auth.middleware.js";

import {
  getAdminOverviewHandler,
  getSystemSettingsHandler,
  upsertSystemSettingHandler,
  getContestSettingsHandler,
  updateContestSettingsHandler,
  getAuditLogsHandler,
  getAdminUsersHandler,
  getProjectProfitPoolAdminHandler,
  getPrizeTreasuryPaymentHistoryHandler,
  getContestSourceVisitReportHandler,
  getAdminChallengeHistoryHandler,
} from "./admin.controller.js";
import {
  activateContestHandler,
  finishContestHandler,
} from "./contest-management.controller.js";
import { getAdminWalletAccountsHandler, getAdminWalletAccountTransactionsHandler, getAdminWalletsHandler, getAdminWithdrawalRequestsHandler, reviewAdminWithdrawalHandler, provisionPrizeTreasuryWalletHandler, getPrizeTreasuryWalletHandler, getTreasuryPrizeFundingHandler, getAdminTreasuryDepositsHandler, getAdminTreasuryLedgerHistoryHandler, getTurnkeyFeeFundHandler, allocateTreasuryPrizeFundHandler, reconcileTreasuryAccountingHandler, getLatestTreasuryReconciliationHandler, executeAdminWalletWithdrawalHandler, reconcileAdminWalletWithdrawalHandler, getAdminWalletNetworkRegistryHandler, updateAdminWalletNetworkHandler, updateAdminWalletAssetHandler, getAdminChainWithdrawalRequestsHandler, reviewAdminChainWithdrawalHandler, executeAdminChainWithdrawalHandler, recoverAdminChainWithdrawalHandler, reconcileAdminChainWithdrawalHandler, emergencyPauseWalletOperationsHandler, resumeWalletOperationsHandler } from "../wallet/wallet.controller.js";
import {
  getPrizePoolHandler,
} from "../contest/prize-pool.controller.js";
import { getEnligneSurveyFeedHandler, getEnligneSurveyAdminReportHandler } from "../enligne-survey/enligne-survey.controller.js";

const router = Router();

router.use(requireAuth, requireAdmin);

router.get("/overview", getAdminOverviewHandler);
router.get("/users", getAdminUsersHandler);
router.get("/settings", getSystemSettingsHandler);
router.post("/settings", upsertSystemSettingHandler);

router.get("/contest-settings/:contestId", getContestSettingsHandler);
router.put("/contest-settings/:contestId", updateContestSettingsHandler);

router.post("/contests/:contestId/activate", activateContestHandler);
router.post("/contests/:contestId/finish", finishContestHandler);

router.get("/audit-logs", getAuditLogsHandler);
router.get("/source-visit-report", getContestSourceVisitReportHandler);
router.get("/enligne-survey/feed", getEnligneSurveyFeedHandler);
router.get("/enligne-survey/report", getEnligneSurveyAdminReportHandler);
router.get("/challenge-history", getAdminChallengeHistoryHandler);
router.get("/wallets", getAdminWalletsHandler);
router.get("/wallet-accounts", getAdminWalletAccountsHandler);
router.get("/wallet-accounts/:walletAccountId/transactions", getAdminWalletAccountTransactionsHandler);
router.get("/wallet-networks", getAdminWalletNetworkRegistryHandler);
router.post("/wallet-emergency-pause", emergencyPauseWalletOperationsHandler);
router.post("/wallet-emergency-resume", resumeWalletOperationsHandler);
router.patch("/wallet-networks/:networkId", updateAdminWalletNetworkHandler);
router.patch("/wallet-assets/:assetId", updateAdminWalletAssetHandler);
router.get("/wallet-chain-withdrawals", getAdminChainWithdrawalRequestsHandler);
router.post("/wallet-chain-withdrawals/:withdrawalId/review", reviewAdminChainWithdrawalHandler);
router.post("/wallet-chain-withdrawals/:withdrawalId/execute", executeAdminChainWithdrawalHandler);
router.post("/wallet-chain-withdrawals/:withdrawalId/recover", recoverAdminChainWithdrawalHandler);
router.post("/wallet-chain-withdrawals/:withdrawalId/reconcile", reconcileAdminChainWithdrawalHandler);
router.get("/treasury-wallet", getPrizeTreasuryWalletHandler);
router.post("/treasury-wallet/provision", provisionPrizeTreasuryWalletHandler);
router.get("/treasury-wallet/prize-funding", getTreasuryPrizeFundingHandler);
router.get("/treasury-wallet/deposits", getAdminTreasuryDepositsHandler);
router.get("/treasury-wallet/ledger-history", getAdminTreasuryLedgerHistoryHandler);
router.get("/turnkey-fee-fund", getTurnkeyFeeFundHandler);
router.get("/treasury-wallet/reconciliation", getLatestTreasuryReconciliationHandler);
router.post("/treasury-wallet/reconciliation", reconcileTreasuryAccountingHandler);
router.post("/treasury-wallet/allocate-prize-fund", allocateTreasuryPrizeFundHandler);
router.get("/wallet-withdrawals", getAdminWithdrawalRequestsHandler);
router.post("/wallet-withdrawals/:withdrawalId/review", reviewAdminWithdrawalHandler);
router.post("/wallet-withdrawals/:withdrawalId/execute", executeAdminWalletWithdrawalHandler);
router.post("/wallet-withdrawals/:withdrawalId/reconcile", reconcileAdminWalletWithdrawalHandler);
router.get("/project-profit-pool", getProjectProfitPoolAdminHandler);
router.get("/prize-treasury-payment-history", getPrizeTreasuryPaymentHistoryHandler);
router.get("/prize-pool/:contestId", getPrizePoolHandler);

export default router;
