package com.utsav.clubfund.report;

import com.utsav.clubfund.common.ApiException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.jspecify.annotations.NonNull;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

@Service
public class ReportService {
    private static final Map<String, String> TITLES = Map.ofEntries(
        Map.entry("financial-summary", "Financial summary"), Map.entry("daily-collections", "Daily collections"),
        Map.entry("cash-bank", "Cash and bank"), Map.entry("collector-dues", "Collector dues"),
        Map.entry("locality-totals", "Locality totals"), Map.entry("budget-actual", "Budget vs actual"),
        Map.entry("vendor-dues", "Vendor dues"), Map.entry("donor-history", "Donor history"),
        Map.entry("refunds-reversals", "Refunds & reversals"), Map.entry("annual-summary", "Annual summary"),
        Map.entry("transaction-ledger", "Debit & credit ledger")
    );

    private final JdbcTemplate jdbc;
    public ReportService(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    @Transactional(readOnly = true)
    @PreAuthorize("hasAuthority('REPORT_VIEW')")
    public ReportDtos.ReportResponse get(@NonNull UUID festivalId, String typeInput) {
        if (!Boolean.TRUE.equals(jdbc.queryForObject("SELECT EXISTS(SELECT 1 FROM festivals WHERE id = ?)", Boolean.class, festivalId))) throw ApiException.notFound("Festival not found.");
        String type = typeInput == null ? "" : typeInput.trim().toLowerCase(Locale.ROOT);
        String title = TITLES.get(type);
        if (title == null) throw ApiException.notFound("Report not found.");
        List<String> columns;
        String sql;
        Object[] args = new Object[]{festivalId};
        String note = "Values come from saved donation and reviewed request records. These operational summaries do not replace a reconciled cash or bank ledger.";
        switch (type) {
            case "financial-summary" -> {
                columns = List.of("Measure", "Amount / count");
                note = "Available balance = approved donations + approved opening/other income - approved expenses - vendor payments - refunds. Pending items are excluded; handovers and transfers are internal movements. This operational balance is not a reconciled cash/bank statement.";
                sql = """
                    WITH donation_totals AS (
                        SELECT COALESCE(SUM(amount) FILTER (WHERE status = 'APPROVED' AND reversed_at IS NULL), 0) AS collected,
                               COUNT(*) FILTER (WHERE status = 'PENDING') AS pending_donations
                        FROM donations WHERE festival_id = ?
                    ), workflow_totals AS (
                        SELECT
                            COALESCE(SUM(amount) FILTER (WHERE status = 'APPROVED' AND category = 'FUNDS' AND details->>'formType' IN ('opening', 'other')), 0) AS other_income,
                            COALESCE(SUM(amount) FILTER (WHERE status = 'APPROVED' AND category = 'EXPENSE'), 0) AS expenses,
                            COALESCE(SUM(amount) FILTER (WHERE status = 'APPROVED' AND category = 'PAYMENT'), 0) AS vendor_payments,
                            COALESCE(SUM(amount) FILTER (WHERE status = 'APPROVED' AND category = 'FUNDS' AND details->>'formType' IN ('refunds', 'refund')), 0) AS refunds,
                            COUNT(*) FILTER (WHERE status = 'PENDING') AS pending_requests
                        FROM workflow_requests WHERE festival_id = ?
                    ), totals AS (
                        SELECT collected, other_income, expenses, vendor_payments, refunds,
                               pending_donations, pending_requests,
                               collected + other_income AS total_income,
                               expenses + vendor_payments + refunds AS total_spending
                        FROM donation_totals CROSS JOIN workflow_totals
                    ), balance AS (
                        SELECT *, total_income - total_spending AS available_balance FROM totals
                    )
                    SELECT 'Approved donations (collected)'::text, collected::text FROM balance
                    UNION ALL SELECT 'Other approved income (opening balance and other)', other_income::text FROM balance
                    UNION ALL SELECT 'Total income', total_income::text FROM balance
                    UNION ALL SELECT 'Approved expenses', expenses::text FROM balance
                    UNION ALL SELECT 'Approved vendor payments', vendor_payments::text FROM balance
                    UNION ALL SELECT 'Approved refunds', refunds::text FROM balance
                    UNION ALL SELECT 'Total spending', total_spending::text FROM balance
                    UNION ALL SELECT 'Available balance', available_balance::text FROM balance
                    UNION ALL SELECT 'Financial position',
                        CASE WHEN available_balance > 0 THEN 'Surplus'
                             WHEN available_balance < 0 THEN 'Deficit (loss)'
                             ELSE 'Break-even' END
                        FROM balance
                    UNION ALL SELECT 'Pending workflow requests (not counted)', pending_requests::text FROM balance
                    UNION ALL SELECT 'Pending donations (not counted)', pending_donations::text FROM balance
                    """;
                args = new Object[]{festivalId, festivalId};
            }
            case "daily-collections" -> {
                columns = List.of("Date", "Entries", "Collected");
                sql = "SELECT collection_date::text, COUNT(*)::text, COALESCE(SUM(amount), 0)::text FROM donations WHERE festival_id = ? AND status = 'APPROVED' AND reversed_at IS NULL GROUP BY collection_date ORDER BY collection_date DESC LIMIT 100";
            }
            case "cash-bank" -> {
                columns = List.of("Account", "Approved fund request amounts");
                sql = "SELECT COALESCE(details->>'account', 'Unspecified'), COALESCE(SUM(amount), 0)::text FROM workflow_requests WHERE festival_id = ? AND category = 'FUNDS' AND status = 'APPROVED' GROUP BY 1 ORDER BY 1";
            }
            case "collector-dues" -> {
                columns = List.of("Submitted by", "Pending handovers", "Amount due");
                sql = "SELECT u.full_name, COUNT(*)::text, COALESCE(SUM(w.amount), 0)::text FROM workflow_requests w JOIN users u ON u.id = w.created_by WHERE w.festival_id = ? AND w.category = 'HANDOVER' AND w.status = 'PENDING' GROUP BY u.id, u.full_name ORDER BY u.full_name";
            }
            case "locality-totals" -> {
                columns = List.of("Locality", "Donors", "Collected");
                sql = "SELECT COALESCE(dn.locality, 'Not provided'), COUNT(DISTINCT dn.id)::text, COALESCE(SUM(d.amount), 0)::text FROM donations d JOIN donors dn ON dn.id = d.donor_id WHERE d.festival_id = ? AND d.status = 'APPROVED' AND d.reversed_at IS NULL GROUP BY 1 ORDER BY 1";
            }
            case "budget-actual" -> {
                columns = List.of("Category", "Budget", "Approved expenses", "Remaining");
                sql = """
                    WITH budgets AS (SELECT CASE LOWER(TRIM(COALESCE(details->>'category', 'Other')))
                        WHEN 'sound' THEN 'Sound system' WHEN 'sound system' THEN 'Sound system'
                        WHEN 'sound decoration' THEN 'Sound decorator' WHEN 'sound decorator' THEN 'Sound decorator'
                        WHEN 'decoration' THEN 'Decorations' WHEN 'decorations' THEN 'Decorations'
                        WHEN 'venue' THEN 'Venue' WHEN 'transport' THEN 'Transport'
                        WHEN 'lighting' THEN 'Lighting' WHEN 'food' THEN 'Food' ELSE 'Other' END AS category,
                        SUM(amount) AS total FROM workflow_requests WHERE festival_id = ? AND category = 'BUDGET' AND status = 'APPROVED' GROUP BY 1),
                    expenses AS (SELECT CASE LOWER(TRIM(COALESCE(details->>'category', 'Other')))
                        WHEN 'sound' THEN 'Sound system' WHEN 'sound system' THEN 'Sound system'
                        WHEN 'sound decoration' THEN 'Sound decorator' WHEN 'sound decorator' THEN 'Sound decorator'
                        WHEN 'decoration' THEN 'Decorations' WHEN 'decorations' THEN 'Decorations'
                        WHEN 'venue' THEN 'Venue' WHEN 'transport' THEN 'Transport'
                        WHEN 'lighting' THEN 'Lighting' WHEN 'food' THEN 'Food' ELSE 'Other' END AS category,
                        SUM(amount) AS total FROM workflow_requests WHERE festival_id = ? AND category = 'EXPENSE' AND status = 'APPROVED' GROUP BY 1)
                    SELECT COALESCE(b.category, e.category), COALESCE(b.total, 0)::text, COALESCE(e.total, 0)::text, (COALESCE(b.total, 0) - COALESCE(e.total, 0))::text FROM budgets b FULL OUTER JOIN expenses e ON e.category = b.category ORDER BY 1
                    """;
                args = new Object[]{festivalId, festivalId};
            }
            case "vendor-dues" -> {
                columns = List.of("Vendor", "Agreement / service", "Agreed", "Paid", "Pending payment", "Due");
                sql = """
                    WITH agreements AS (
                        SELECT id, festival_id, amount, created_at,
                               COALESCE(NULLIF(details->>'vendor', ''), subject) AS vendor,
                               COALESCE(NULLIF(details->>'scope', ''), subject) AS scope
                        FROM workflow_requests WHERE festival_id = ? AND category = 'AGREEMENT' AND status = 'APPROVED'
                    ), vendor_counts AS (
                        SELECT LOWER(TRIM(vendor)) AS vendor_key, COUNT(*) AS agreement_count FROM agreements GROUP BY 1
                    ), agreement_payments AS (
                        SELECT a.id AS agreement_id,
                               COALESCE(SUM(p.amount) FILTER (WHERE p.status = 'APPROVED'), 0) AS paid,
                               COALESCE(SUM(p.amount) FILTER (WHERE p.status = 'PENDING'), 0) AS pending
                        FROM agreements a
                        JOIN vendor_counts vc ON vc.vendor_key = LOWER(TRIM(a.vendor))
                        LEFT JOIN workflow_requests p ON p.festival_id = a.festival_id AND p.category = 'PAYMENT'
                            AND (p.agreement_id = a.id OR (p.agreement_id IS NULL
                                 AND LOWER(TRIM(COALESCE(p.details->>'vendor', ''))) = LOWER(TRIM(a.vendor))
                                 AND vc.agreement_count = 1))
                        GROUP BY a.id
                    ), one_time_payments AS (
                        SELECT COALESCE(NULLIF(p.details->>'vendor', ''), 'Unspecified') AS vendor,
                               COALESCE(SUM(p.amount) FILTER (WHERE p.status = 'APPROVED'), 0) AS paid,
                               COALESCE(SUM(p.amount) FILTER (WHERE p.status = 'PENDING'), 0) AS pending
                        FROM workflow_requests p
                        WHERE p.festival_id = ? AND p.category = 'PAYMENT' AND p.agreement_id IS NULL
                          AND NOT EXISTS (
                              SELECT 1 FROM agreements a JOIN vendor_counts vc ON vc.vendor_key = LOWER(TRIM(a.vendor))
                              WHERE LOWER(TRIM(a.vendor)) = LOWER(TRIM(COALESCE(p.details->>'vendor', '')))
                                AND vc.agreement_count = 1
                          )
                        GROUP BY 1
                    )
                    SELECT a.vendor, a.scope, a.amount::text, COALESCE(p.paid, 0)::text,
                           COALESCE(p.pending, 0)::text, (a.amount - COALESCE(p.paid, 0))::text
                    FROM agreements a LEFT JOIN agreement_payments p ON p.agreement_id = a.id
                    UNION ALL
                    SELECT vendor, 'One-time payment (no agreement)', '0', paid::text, pending::text, '0'
                    FROM one_time_payments
                    ORDER BY 1, 2
                    """;
                args = new Object[]{festivalId, festivalId};
            }
            case "donor-history" -> {
                columns = List.of("Donor", "Locality", "Approved contributions");
                sql = "SELECT dn.name, COALESCE(dn.locality, 'Not provided'), COALESCE(SUM(d.amount), 0)::text FROM donors dn LEFT JOIN donors historical ON historical.id = dn.id OR historical.merged_into_id = dn.id LEFT JOIN donations d ON d.donor_id = historical.id AND d.festival_id = ? AND d.status = 'APPROVED' AND d.reversed_at IS NULL WHERE dn.status = 'ACTIVE' GROUP BY dn.id, dn.name, dn.locality ORDER BY dn.name LIMIT 300";
            }
            case "refunds-reversals" -> {
                columns = List.of("Request", "Status", "Amount", "Submitted by");
                sql = """
                    SELECT COALESCE(details->>'formType', 'Funds request'), status, amount::text, u.full_name FROM workflow_requests w JOIN users u ON u.id = w.created_by
                    WHERE festival_id = ? AND (category = 'REVERSAL' OR (category = 'FUNDS' AND details->>'formType' = 'refunds')) ORDER BY created_at DESC LIMIT 200
                    """;
            }
            case "annual-summary" -> {
                columns = List.of("Festival", "Year", "Approved collections");
                sql = "SELECT f.name, f.year::text, COALESCE(SUM(d.amount), 0)::text FROM festivals f LEFT JOIN donations d ON d.festival_id = f.id AND d.status = 'APPROVED' AND d.reversed_at IS NULL WHERE f.year = (SELECT year FROM festivals WHERE id = ?) GROUP BY f.id, f.name, f.year ORDER BY f.name";
            }
            case "transaction-ledger" -> {
                columns = List.of("Date", "Entry", "Reference", "Details", "Status", "Recorded by", "Reviewed by", "Debit", "Credit");
                note = "Approved donation and fund income are credits. Approved expenses, vendor payments and refunds are debits. Pending items are shown with zero posted value. Handovers and account transfers appear on both sides because they move money internally. Cash-count reconciliation is not included.";
                sql = """
                    SELECT entry_date, entry_type, reference, details, status, recorded_by, reviewed_by, debit, credit
                    FROM (
                      SELECT d.collection_date::text AS entry_date, 'Donation'::text AS entry_type,
                        COALESCE(NULLIF(d.receipt_number, ''), d.entry_number) AS reference,
                        concat_ws(' · ', d.donor_name_snapshot, d.method) AS details, d.status,
                        collector.full_name AS recorded_by, COALESCE(reviewer.full_name, '—') AS reviewed_by,
                        CASE WHEN d.reversed_at IS NOT NULL THEN d.amount ELSE 0 END::text AS debit,
                        CASE WHEN d.status = 'APPROVED' AND d.reversed_at IS NULL THEN d.amount ELSE 0 END::text AS credit,
                        d.collection_date AS sort_date
                      FROM donations d
                      JOIN users collector ON collector.id = d.collected_by
                      LEFT JOIN users reviewer ON reviewer.id = d.approved_by
                      WHERE d.festival_id = ?
                      UNION ALL
                      SELECT w.created_at::date::text,
                        CASE w.category
                          WHEN 'EXPENSE' THEN 'Expense'
                          WHEN 'PAYMENT' THEN 'Vendor payment'
                          WHEN 'FUNDS' THEN CASE w.details->>'formType' WHEN 'opening' THEN 'Opening balance' WHEN 'other' THEN 'Other income' WHEN 'transfer' THEN 'Account transfer' WHEN 'refunds' THEN 'Refund' ELSE 'Fund request' END
                          WHEN 'HANDOVER' THEN 'Cash handover'
                          WHEN 'AGREEMENT' THEN 'Vendor agreement'
                          WHEN 'BUDGET' THEN 'Planned budget'
                          WHEN 'REVERSAL' THEN 'Reversal request'
                          WHEN 'CLOSING' THEN 'Cash count'
                          WHEN 'IN_KIND' THEN 'In-kind gift'
                          ELSE w.category END,
                        'REQ-' || upper(substr(replace(w.id::text, '-', ''), 1, 8)),
                        concat_ws(' · ', NULLIF(w.subject, ''), NULLIF(w.details->>'category', w.subject),
                          CASE WHEN w.details->>'vendor' = w.subject THEN NULL ELSE NULLIF(w.details->>'vendor', '') END,
                          NULLIF(w.details->>'scope', ''), NULLIF(w.details->>'purpose', ''), NULLIF(w.details->>'note', ''),
                          NULLIF(w.details->>'expectedDate', ''), NULLIF(w.details->>'account', ''),
                          NULLIF(w.details->>'fromAccount', ''), NULLIF(w.details->>'toAccount', ''),
                          NULLIF(w.details->>'reference', ''), NULLIF(w.details->>'receiptNumber', ''),
                          NULLIF(w.details->>'transactionNumber', '')),
                        w.status, creator.full_name, COALESCE(reviewer.full_name, '—'),
                        CASE WHEN w.status = 'APPROVED' AND (w.category IN ('EXPENSE', 'PAYMENT') OR (w.category = 'FUNDS' AND w.details->>'formType' IN ('refunds', 'refund')) OR w.category = 'HANDOVER' OR (w.category = 'FUNDS' AND w.details->>'formType' = 'transfer')) THEN w.amount ELSE 0 END::text,
                        CASE WHEN w.status = 'APPROVED' AND ((w.category = 'FUNDS' AND w.details->>'formType' IN ('opening', 'other')) OR w.category = 'HANDOVER' OR (w.category = 'FUNDS' AND w.details->>'formType' = 'transfer')) THEN w.amount ELSE 0 END::text,
                        w.created_at::date
                      FROM workflow_requests w
                      JOIN users creator ON creator.id = w.created_by
                      LEFT JOIN users reviewer ON reviewer.id = w.reviewed_by
                      WHERE w.festival_id = ? AND w.category IN ('EXPENSE', 'PAYMENT', 'FUNDS', 'HANDOVER', 'AGREEMENT', 'BUDGET', 'REVERSAL', 'CLOSING', 'IN_KIND')
                    ) ledger
                    ORDER BY sort_date DESC, reference DESC
                    """;
                args = new Object[]{festivalId, festivalId};
            }
            default -> throw ApiException.notFound("Report not found.");
        }
        List<List<String>> rows = jdbc.query(sql, (rs, rowNum) -> {
            java.util.ArrayList<String> values = new java.util.ArrayList<>(columns.size());
            for (int index = 1; index <= columns.size(); index++) values.add(rs.getString(index));
            return List.copyOf(values);
        }, args);
        return new ReportDtos.ReportResponse(type, title, columns, rows, note);
    }
}
