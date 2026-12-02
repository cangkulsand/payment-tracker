export type Month = string; // 'YYYY-MM'
export type PaymentStatus = "pending" | "approved" | "rejected";
export type Flag =
  | "unreadable"
  | "wrong_account"
  | "amount_mismatch"
  | "duplicate_reference"
  | "date_out_of_range";

export interface Balance {
  monthsOwed: number;
  totalOwedSen: number;
  owedToDateSen: number;
  paidSen: number;
  remainingSen: number;
  arrearsSen: number;
}
export type GridState = "paid" | "partial" | "due" | "upcoming" | "excused";
export interface GridCell {
  month: Month;
  state: GridState;
}
export interface Summary {
  collectedSen: number;
  expectedSen: number;
  remainingSen: number;
}
export interface ReceiptReading {
  amountSen: number | null;
  paidAt: string | null;
  referenceNo: string | null;
  recipientName: string | null;
  recipientAccount: string | null;
  bank: string | null;
}
export interface CollectionDto {
  id: string;
  name: string;
  startMonth: Month;
  endMonth: Month;
  monthlyAmountSen: number;
  openingBalanceSen: number;
  status: "active" | "closed";
}
export interface PaymentDto {
  id: string;
  participantId: string;
  participantName: string;
  amountSen: number;
  paidOn: string;
  referenceNo: string | null;
  note: string | null;
  status: PaymentStatus;
  flags: Flag[];
  rejectReason: string | null;
  hasReceipt: boolean;
  aiReading: ReceiptReading | null;
  createdAt: string;
}
export interface MyCollectionDto {
  collection: CollectionDto;
  participantId: string;
  balance: Balance;
  grid: GridCell[];
  summary: Summary;
}
export interface ParticipantRowDto {
  id: string;
  displayName: string;
  userId: string | null;
  startMonth: Month | null;
  endMonth: Month | null;
  monthlyAmountSen: number | null;
  excusedMonths: Month[];
  adjustmentSen: number;
  adjustmentNote: string | null;
  balance: Balance;
}
