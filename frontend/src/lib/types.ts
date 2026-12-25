export type Member = {
  id: string;
  fullName: string;
  phone: string;
  status: string;
  roles: string[];
  permissions: string[];
  mustChangePassword: boolean;
};

export type Profile = {
  id: string;
  fullName: string;
  phone: string;
  address: string | null;
  status: string;
  roles: string[];
  mustChangePassword: boolean;
  createdAt: string;
  lastLoginAt: string | null;
};

export type AdminUser = {
  id: string;
  fullName: string;
  phone: string;
  status: string;
  roles: string[];
  mustChangePassword: boolean;
  createdAt: string;
  lastLoginAt: string | null;
};

export type NotificationItem = {
  id: string;
  kind: string;
  title: string;
  body: string;
  href: string;
  createdAt: string;
  readAt: string | null;
};

export type NotificationInbox = {
  items: NotificationItem[];
  unreadCount: number;
};

export type Festival = {
  id: string;
  name: string;
  year: number;
  status: "PLANNING" | "ACTIVE" | "CLOSED" | "ARCHIVED";
};

export type Donor = {
  id: string;
  name: string;
  phoneMasked?: string | null;
  locality?: string | null;
  lastContributionYear?: number | null;
  lastContributionAmount?: string | null;
};

export type PageResponse<T> = {
  items: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
};

export type Donation = {
  id: string;
  number: string;
  donorId: string;
  donorName: string;
  amount: string;
  method: "CASH" | "UPI" | "BANK_TRANSFER";
  status: "PENDING" | "APPROVED" | "REJECTED" | "WITHDRAWN" | "REVERSED";
  collectedByName: string;
  createdAt: string;
  collectionDate?: string;
  onlineReference?: string;
};

export type DashboardSummary = {
  approvedDonations: string;
  pendingDonations: number;
  approvedDonationCount: number;
  recentDonations: Donation[];
  weeklyCollections?: WeeklyCollections;
  availableBalance: string;
  totalExpenses: string;
};

export type WeeklyCollections = {
  weekStart: string;
  weekEnd: string;
  asOfDate: string;
  total: string;
  days: { date: string; amount: string; entries: number }[];
};

export type ApiProblem = {
  title?: string;
  detail?: string;
  message?: string;
  errors?: Record<string, string>;
};
