package com.utsav.clubfund.report;

import java.util.List;

public final class ReportDtos {
    private ReportDtos() { }

    public record ReportResponse(String type, String title, List<String> columns, List<List<String>> rows,
                                 String note) { }
}
