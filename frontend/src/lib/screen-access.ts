const screenPermissions: Record<string, string[]> = {
  admin: ["ADMIN_PANEL_ACCESS"],
  collect: ["DONATION_CREATE"],
  records: ["DONATION_VIEW_OWN", "DONATION_VIEW_ALL"],
  donors: ["DONOR_SEARCH"],
  donor: ["DONOR_SEARCH"],
  adddonor: ["DONOR_CREATE"],
  members: ["MEMBER_MANAGE"],
  member: ["MEMBER_MANAGE"],
  editdonor: ["DONOR_EDIT_DETAILS"],
  merge: ["DONOR_MERGE"],
  commitments: ["DONOR_SEARCH"],
  newtarget: ["COMMITMENT_MANAGE"],
  newmember: ["USER_CREATE"],
  roles: ["ROLE_ASSIGN", "ROLE_PERMISSION_EDIT"],
  settings: ["SYSTEM_CONFIG"],
  audit: ["AUDIT_VIEW"],
  security: ["ACCOUNT_UNLOCK"],
  backups: ["BACKUP_VIEW"],
  reports: ["REPORT_VIEW"],
  report: ["REPORT_VIEW"],
  expenses: ["EXPENSE_REQUEST", "EXPENSE_APPROVE", "DONATION_VIEW_ALL"],
  expense: ["EXPENSE_REQUEST"],
  voucher: ["EXPENSE_REQUEST", "EXPENSE_APPROVE", "DONATION_VIEW_ALL"],
  handover: ["HANDOVER_REQUEST", "HANDOVER_RECORD"],
  reconciliation: ["HANDOVER_RECORD", "CLOSE_CONFIRM"],
  register: ["REGISTER_CLOSE", "CLOSE_CONFIRM"],
  registercash: ["REGISTER_CLOSE", "CLOSE_CONFIRM"],
  count: ["REGISTER_CLOSE", "CLOSE_CONFIRM"],
  funds: ["FUND_PROPOSE", "FUND_CONFIRM"],
  opening: ["FUND_PROPOSE"],
  other: ["FUND_PROPOSE"],
  transfer: ["FUND_PROPOSE"],
  refunds: ["FUND_PROPOSE"],
  gift: ["IN_KIND_RECORD"],
  reversal: ["REVERSAL_REQUEST", "REVERSAL_APPROVE"],
  verify: ["ONLINE_VERIFY"],
  payment: ["EXPENSE_PAYMENT_RECORD", "EXPENSE_PAYMENT_VERIFY"],
  agreements: ["VENDOR_MANAGE", "EXPENSE_PAYMENT_VERIFY"],
  addagreement: ["VENDOR_MANAGE"],
  vendors: ["VENDOR_MANAGE", "EXPENSE_PAYMENT_RECORD"],
  addvendor: ["VENDOR_MANAGE"],
  budgets: ["BUDGET_MANAGE"],
  categories: ["EXPENSE_CATEGORY_MANAGE"],
  newbudget: ["BUDGET_MANAGE"],
  closing: ["CLOSE_CONFIRM", "REGISTER_CLOSE"],
  approvals: ["DONATION_APPROVE", "MEMBERSHIP_REVIEW", "EXPENSE_APPROVE", "HANDOVER_RECORD", "EXPENSE_PAYMENT_VERIFY", "ONLINE_VERIFY", "FUND_CONFIRM", "CLOSE_CONFIRM", "REVERSAL_APPROVE", "ROLE_ASSIGN"],
  confirmations: ["ROLE_ASSIGN"],
};

const workflowCreatePermissions: Record<string, string> = {
  expense: "EXPENSE_REQUEST",
  handover: "HANDOVER_REQUEST",
  payment: "EXPENSE_PAYMENT_RECORD",
  addagreement: "VENDOR_MANAGE",
  addvendor: "VENDOR_MANAGE",
  opening: "FUND_PROPOSE",
  other: "FUND_PROPOSE",
  transfer: "FUND_PROPOSE",
  refunds: "FUND_PROPOSE",
  gift: "IN_KIND_RECORD",
  reversal: "REVERSAL_REQUEST",
  count: "REGISTER_CLOSE",
  newbudget: "BUDGET_MANAGE",
  batch: "SUBMISSION_CREATE",
};

export function canAccessScreen(slug: string, permissions: string[]): boolean {
  const required = screenPermissions[slug];
  return !required || required.some((permission) => permissions.includes(permission));
}

export function canCreateExpense(permissions: string[], roles: string[]): boolean {
  const hasElevatedFinanceRole = roles.some((role) => ["COMMITTEE", "CASHIER", "SUPER_ADMIN", "FESTIVAL_COMMITTEE", "FESTIVAL_CASHIER"].includes(role));
  const memberOnly = roles.includes("MEMBER") && !hasElevatedFinanceRole;
  return permissions.includes("EXPENSE_REQUEST") && !memberOnly;
}

export function getWorkflowCreatePermission(slug: string): string | undefined {
  return workflowCreatePermissions[slug];
}

export function canReviewWorkflows(permissions: string[]): boolean {
  return ["EXPENSE_APPROVE", "HANDOVER_RECORD", "EXPENSE_PAYMENT_VERIFY", "ONLINE_VERIFY", "FUND_CONFIRM", "BUDGET_MANAGE", "CLOSE_CONFIRM", "REVERSAL_APPROVE", "ROLE_ASSIGN", "DONATION_APPROVE"].some((permission) => permissions.includes(permission));
}
