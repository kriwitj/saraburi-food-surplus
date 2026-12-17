export const kinds = { pickup: 'รับเข้า', transfer: 'โอนสต็อก', delivery: 'ส่งมอบ' } as const;
export const statuses = {
  RECEIVED: 'รับเข้าสต็อกแล้ว',
  NO_GOODS: 'ไม่มีสินค้า',
  REJECTED: 'ส่งคืนร้าน',
  TRANSFERRED: 'โอนแล้ว',
  DELIVERED: 'ส่งมอบแล้ว',
} as const;
export interface FieldEntry {
  id: string;
  kind: keyof typeof kinds;
  status: keyof typeof statuses;
  occurred_at: string;
  place: string;
  incoming: boolean;
  pieces: number;
  grams: number;
}
export interface FieldResults {
  rows: FieldEntry[];
  hasMore: boolean;
}
