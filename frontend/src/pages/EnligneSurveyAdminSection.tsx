import { useCallback, useEffect, useState } from "react";
import { getAdminEnligneSurveyFeed, getAdminEnligneSurveyReport, type AdminEnligneSurveyReport } from "../services/api";
import LoadingIndicator from "../components/LoadingIndicator";

type FeedItem = {
  id?: string;
  name?: string;
  type?: string;
  network?: string;
  countries?: string[];
  loi?: string | null;
  supplier_payout?: string;
  payout_currency?: string;
  points?: string;
  currency?: string;
};

function money(value: string | null | undefined, locale: string): string {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed)
    ? new Intl.NumberFormat(locale, { style: "currency", currency: "USD", maximumFractionDigits: 4 }).format(parsed)
    : "—";
}

export default function EnligneSurveyAdminSection({ fa }: { fa: boolean }) {
  const [report, setReport] = useState<AdminEnligneSurveyReport | null>(null);
  const [feed, setFeed] = useState<FeedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedLoading, setFeedLoading] = useState(false);
  const [error, setError] = useState("");
  const [feedError, setFeedError] = useState("");
  const locale = fa ? "fa-IR" : "en-US";

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setReport(await getAdminEnligneSurveyReport());
    } catch {
      setError(fa ? "گزارش Enligne دریافت نشد." : "Could not load the Enligne report.");
    } finally {
      setLoading(false);
    }
  }, [fa]);

  const loadFeed = useCallback(async () => {
    setFeedLoading(true);
    setFeedError("");
    try {
      const response = await getAdminEnligneSurveyFeed("all", 20) as { data?: FeedItem[] };
      const items = Array.isArray(response?.data) ? response.data : [];
      setFeed(items);
    } catch {
      setFeedError(fa ? "دریافت فهرست فرصت‌ها از Enligne ناموفق بود." : "Could not load Enligne inventory.");
    } finally {
      setFeedLoading(false);
    }
  }, [fa]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const summary = report?.summary;
  const config = report?.configuration;
  const metrics = [
    { label: fa ? "کل Postbackها" : "Total postbacks", value: summary?.callbackCount ?? 0 },
    { label: fa ? "تکمیل‌ها" : "Completions", value: summary?.completionCount ?? 0 },
    { label: fa ? "برگشت‌ها" : "Reversals", value: summary?.reversalCount ?? 0 },
    { label: fa ? "نیازمند تطبیق" : "Needs reconciliation", value: summary?.reviewRequiredCount ?? 0 },
  ];

  return (
    <section className="admin-panel" aria-labelledby="enligne-admin-title">
      <div className="admin-source-report__heading">
        <div>
          <h2 id="enligne-admin-title">{fa ? "Enligne Survey" : "Enligne Survey"}</h2>
          <p className="admin-footnote">
            {fa
              ? "وضعیت اتصال، فرصت‌های موجود، رویدادهای دریافتی و درآمد ناشر."
              : "Connection status, available inventory, received events and publisher revenue."}
          </p>
        </div>
        <div className="admin-source-report__actions">
          <button className="admin-refresh" type="button" onClick={() => void load()} disabled={loading}>
            ↻ {fa ? "به‌روزرسانی گزارش" : "Refresh report"}
          </button>
          <button className="cta-button" type="button" onClick={() => void loadFeed()} disabled={feedLoading}>
            {feedLoading ? (fa ? "در حال دریافت…" : "Loading…") : (fa ? "بررسی فرصت‌های موجود" : "Preview inventory")}
          </button>
        </div>
      </div>

      {loading && !report && <div className="admin-empty"><LoadingIndicator label={fa ? "در حال دریافت اطلاعات Enligne…" : "Loading Enligne data…"} /></div>}
      {error && <div className="admin-message admin-message--error" role="alert">{error}</div>}

      {config && (
        <div className="admin-settings-list">
          <article className="admin-setting-row">
            <div>
              <strong>{fa ? "وضعیت پیکربندی" : "Configuration status"}</strong>
              <small>{fa ? "کلید API" : "API key"}: {config.apiKeyConfigured ? "✓" : "—"} · {fa ? "Placement" : "Placement"}: {config.placementConfigured ? "✓" : "—"} · Postback: {config.postbackConfigured ? "✓" : "—"}</small>
              <small>{fa ? "شناسه Placement" : "Placement ID"}: {config.placementId ?? "—"}</small>
            </div>
          </article>
        </div>
      )}

      {summary && (
        <>
          <div className="admin-metrics-grid admin-source-report__metrics">
            {metrics.map((metric) => (
              <article className="admin-metric-card" key={metric.label}>
                <span className="admin-metric-card__label">{metric.label}</span>
                <strong>{metric.value.toLocaleString(locale)}</strong>
              </article>
            ))}
            <article className="admin-metric-card">
              <span className="admin-metric-card__label">{fa ? "درآمد خالص ثبت‌شده ناشر (USD)" : "Net posted publisher revenue (USD)"}</span>
              <strong>{money(summary.netSupplierRevenueUsd, locale)}</strong>
            </article>
            <article className="admin-metric-card">
              <span className="admin-metric-card__label">{fa ? "Screened out" : "Screened out"}</span>
              <strong>{summary.screenedOutCount.toLocaleString(locale)}</strong>
            </article>
          </div>
          <p className="admin-footnote">
            {fa
              ? "درآمد بر اساس Supplier Commission دلاری ثبت می‌شود. برگشت‌های معتبر با حساب‌های بدهکار و بستانکار معکوس ثبت و از درآمد خالص کسر می‌شوند؛ پاداش Respondent و موجودی کیف پول کاربران از این دفتر جداست."
              : "Revenue is recorded from the USD supplier commission. Matched reversals use inverse debit/credit accounts and reduce net revenue. Respondent rewards and user wallet balances remain separate."}
          </p>
        </>
      )}

      {feedError && <div className="admin-message admin-message--error" role="alert">{feedError}</div>}
      {feed.length > 0 && (
        <>
          <h3>{fa ? "پیش‌نمایش فرصت‌های Enligne" : "Enligne inventory preview"}</h3>
          <div className="admin-settings-list">
            {feed.map((item, index) => (
              <article className="admin-setting-row" key={item.id ?? index}>
                <div>
                  <strong>{item.name ?? item.id ?? (fa ? "فرصت بدون عنوان" : "Untitled opportunity")}</strong>
                  <small>{item.type ?? "—"} · {item.network ?? "—"} · {item.loi ? (fa ? "مدت: " : "LOI: ") + item.loi + (fa ? " دقیقه" : " min") : "—"}</small>
                  <small>{fa ? "کمیسیون ناشر" : "Supplier commission"}: {money(item.supplier_payout, locale)} · {fa ? "پاداش کاربر" : "Member reward"}: {item.points ?? "—"} {item.currency ?? ""}</small>
                  <small>{fa ? "کشورهای هدف" : "Target countries"}: {(item.countries ?? []).join(", ") || "—"}</small>
                </div>
              </article>
            ))}
          </div>
        </>
      )}

      <h3>{fa ? "آخرین رویدادهای مالی" : "Recent accounting entries"}</h3>
      {!report?.recentAccountingEntries.length ? (
        <p className="admin-empty">{fa ? "هنوز رویداد مالی Enligne ثبت نشده است." : "No Enligne accounting entries yet."}</p>
      ) : (
        <div className="admin-settings-list">
          {report.recentAccountingEntries.map((entry) => (
            <article className="admin-setting-row" key={entry.referenceKey}>
              <div>
                <strong>{entry.entryType} · {entry.status}</strong>
                <small>{entry.transactionId} · {new Date(entry.createdAt).toLocaleString(locale)}</small>
                <small>{entry.offerName ?? "—"} · {entry.countryIso ?? "—"}</small>
                <small>{fa ? "تغییر درآمد" : "Revenue delta"}: {money(entry.amountUsd === null ? null : (entry.entryType === "REVENUE_REVERSAL" ? "-" + entry.amountUsd : entry.amountUsd), locale)}</small>
                {(entry.debitAccount || entry.creditAccount) && <small>{fa ? "بدهکار" : "Debit"}: {entry.debitAccount} · {fa ? "بستانکار" : "Credit"}: {entry.creditAccount}</small>}
                {entry.note && <small>{entry.note}</small>}
              </div>
            </article>
          ))}
        </div>
      )}

      <h3>{fa ? "آخرین Postbackها" : "Recent postbacks"}</h3>
      {!report?.recentPostbacks.length ? (
        <p className="admin-empty">{fa ? "هنوز Postback دریافت نشده است." : "No postbacks received yet."}</p>
      ) : (
        <div className="admin-settings-list">
          {report.recentPostbacks.map((event) => (
            <article className="admin-setting-row" key={event.transactionId + ":" + event.surveyStatus}>
              <div>
                <strong>{event.offerName ?? event.campaignId ?? event.transactionId}</strong>
                <small>{fa ? "وضعیت" : "Status"}: {event.surveyStatus} · {event.countryIso ?? "—"} · {new Date(event.receivedAt).toLocaleString(locale)}</small>
                <small>{fa ? "کمیسیون ناشر" : "Supplier commission"}: {money(event.supplierCommissionUsd, locale)} · {fa ? "پاداش کاربر" : "Respondent reward"}: {event.respondentCommission ?? "—"}</small>
                <small>{fa ? "شناسه تراکنش" : "Transaction"}: {event.transactionId}</small>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
