export type OrgPlanId = "free" | "pro" | "max";

export type OrgAccount = {
  id: string;
  cafeName: string;
  phone: string;
  cardNumber: string | null;
  plan: OrgPlanId;
  storedPlan: OrgPlanId;
  planExpiresAt: string | null;
  planStartedAt: string | null;
  planNote: string | null;
  blocked: boolean;
  createdAt: string;
  updatedAt: string;
  usage: { groups: number; limit: number | null };
  features: { messaging: boolean };
  prices: { pro: number; max: number };
};

export type OrgGroup = {
  id: string;
  name: string;
  totalRial: number;
  inviteToken: string;
  invitePath: string;
  receiptCount: number;
  memberCount: number;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
};

export type OrgGroupMember = {
  id: string;
  displayName: string;
  joinedAt: string;
  amountRial: number | null;
  paid: boolean;
  paidAt: string | null;
};

export type OrgGroupMessage = {
  id: string;
  body: string;
  discountCode: string;
  createdAt: string;
};

export type OrgGroupChatMessage = {
  id: string;
  memberId: string;
  displayName: string;
  body: string;
  createdAt: string;
};

export type OrgGroupDetail = {
  group: OrgGroup;
  receipts: { id: string; createdAt: string }[];
  members: OrgGroupMember[];
  split: boolean;
  canMessage: boolean;
  messages: OrgGroupMessage[];
};

export type OrgPaymentRequest = {
  id: string;
  plan: "pro" | "max";
  amountToman: number;
  note: string;
  hasReceipt: boolean;
  status: "pending" | "approved" | "rejected";
  adminNote: string;
  createdAt: string;
  reviewedAt: string | null;
};

export type OrgInvite = {
  groupId: string;
  groupName: string;
  cafeName: string;
  totalRial: number;
  receiptCount: number;
  memberCount: number;
  createdAt: string;
};

export type OrgMemberGroup = {
  group: {
    id: string;
    name: string;
    cafeName: string;
    cardNumber: string | null;
    totalRial: number;
    createdAt: string;
  };
  receipts: { id: string; createdAt: string }[];
  members: OrgGroupMember[];
  split: boolean;
  messages: OrgGroupMessage[];
  chat: OrgGroupChatMessage[];
  me: { memberId: string };
};
