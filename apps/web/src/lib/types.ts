export type PrinterState = 'ready' | 'printing' | 'paper_out' | 'jam' | 'offline' | 'error' | 'unknown';
export type OrderStatus =
  | 'draft'
  | 'awaiting_payment'
  | 'held'
  | 'queued'
  | 'printing'
  | 'printed'
  | 'failed'
  | 'cancelled'
  | 'expired';

export interface KioskRow {
  id: string;
  code: string;
  name: string;
  location: string;
  enabled: boolean;
  supports_colour: boolean;
  supports_duplex: boolean;
  rate_bw_paise: number;
  rate_colour_paise: number;
  duplex_discount_pct: number;
  cost_bw_paise: number;
  cost_colour_paise: number;
  paper_capacity: number;
  paper_level: number;
  printer_state: PrinterState;
  printer_message: string | null;
  agent_version: string | null;
  last_seen_at: Date | null;
  device_key_hash: string;
  created_at: Date;
  updated_at: Date;
}

export interface OrderRow {
  id: string;
  kiosk_id: string;
  access_key_hash: string;
  status: OrderStatus;
  present: boolean;
  token_no: number | null;
  token_day: Date | null;
  file_key: string;
  file_name: string;
  file_mime: string;
  file_bytes: number;
  page_count: number | null;
  file_deleted_at: Date | null;
  page_range: string | null;
  pages: number | null;
  copies: number;
  colour: boolean;
  duplex: boolean;
  sheets: number | null;
  amount_paise: number | null;
  rp_order_id: string | null;
  rp_payment_id: string | null;
  customer_contact: string | null;
  paid_at: Date | null;
  queued_at: Date | null;
  claimed_at: Date | null;
  lease_expires_at: Date | null;
  submitted_at: Date | null;
  attempts: number;
  printed_sheets: number;
  printed_at: Date | null;
  fail_reason: string | null;
  refund_paise: number;
  refund_id: string | null;
  refund_status: 'pending' | 'processed' | 'failed' | null;
  refunded_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

/** What the customer's phone sees about their kiosk. */
export interface PublicKiosk {
  code: string;
  name: string;
  location: string;
  rates: {
    rate_bw_paise: number;
    rate_colour_paise: number;
    duplex_discount_pct: number;
    supports_colour: boolean;
    supports_duplex: boolean;
  };
  online: boolean;
  accepting: boolean;
  statusText: string;
  queueLength: number;
  paperLevel: number;
}

/** What the customer's phone sees about their order. */
export interface PublicOrder {
  id: string;
  status: OrderStatus;
  kiosk: { code: string; name: string; location: string };
  token: number | null;
  fileName: string;
  pageCount: number | null;
  pageRange: string | null;
  pages: number | null;
  copies: number;
  colour: boolean;
  duplex: boolean;
  sheets: number | null;
  amountPaise: number | null;
  queuePosition: number | null;
  printedSheets: number;
  failReason: string | null;
  refundPaise: number;
  refundStatus: string | null;
  printerIssue: string | null;
  paidAt: string | null;
  printedAt: string | null;
  createdAt: string;
}
