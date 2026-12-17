export type CategoryId = 1 | 2 | 3 | 4 | 5 | 6 | 7;
export type CategoryCode =
  | 'dairy'
  | 'bakery'
  | 'beverage'
  | 'meat'
  | 'produce'
  | 'other'
  | 'coffee';

export interface CategoryMeta {
  id: CategoryId;
  code: CategoryCode;
  name: string;
  short: string;
  colorClass: string;
}

export const CATEGORIES: CategoryMeta[] = [
  { id: 1, code: 'dairy', name: 'ผลิตภัณฑ์นม', short: 'นม', colorClass: 'bg-sky-100 text-sky-700 border-sky-200' },
  { id: 2, code: 'bakery', name: 'ผลิตภัณฑ์เบเกอรี่', short: 'เบเกอรี่', colorClass: 'bg-amber-100 text-amber-700 border-amber-200' },
  { id: 3, code: 'beverage', name: 'เครื่องดื่ม', short: 'เครื่องดื่ม', colorClass: 'bg-cyan-100 text-cyan-700 border-cyan-200' },
  { id: 4, code: 'meat', name: 'ผลิตภัณฑ์จากสัตว์', short: 'จากสัตว์', colorClass: 'bg-rose-100 text-rose-700 border-rose-200' },
  { id: 5, code: 'produce', name: 'ผัก/ผลไม้', short: 'ผัก/ผลไม้', colorClass: 'bg-emerald-100 text-emerald-700 border-emerald-200' },
  { id: 6, code: 'other', name: 'อื่นๆ', short: 'อื่นๆ', colorClass: 'bg-purple-100 text-purple-700 border-purple-200' },
  { id: 7, code: 'coffee', name: 'กากกาแฟ (ใส่ดินปลูกต้นไม้)', short: 'กากกาแฟ', colorClass: 'bg-stone-200 text-stone-700 border-stone-300' },
];

export type UserRole = 'STORE_STAFF' | 'RECEIVER' | 'SENDER' | 'BOTH' | 'DISTRICT_ADMIN' | 'PROVINCE_ADMIN';

export interface UserProfile {
  id: string;
  code: string;
  shortName: string;
  fullName: string;
  role: UserRole;
  branchId?: string | null;
  roleLabel: string;
  networkAffiliation: string;
  districtId: number | null;
  subdistrictId?: number | null;
  areaLabel: string;
  avatarChar: string;
  avatarColor: string;
}

export interface ProductMaster {
  imageId?:string|null;
  id: string;
  barcode: string;
  name: string;
  categoryCode: CategoryCode;
  categoryId: CategoryId;
  weightGrams: number;
  isVerified: boolean;
  aliases?: string[];
}

export interface Declaration {
  revision: number;
  stamp: string;
  id: string;
  mode: 'ITEMIZED' | 'SUMMARY';
  total: number;
  photoUrl: string;
  contact: string;
  phone: string | null;
  items: { productId: string; quantityPcs: number }[];
}

export interface BranchItem {
  branchPhone?: string | null;
  pending?: Declaration[];
  ready?: Declaration | null;
  latitude?: number | null;
  longitude?: number | null;
  googleMapsUrl?: string | null;
  id: string;
  branchCode: string;
  branchName: string;
  districtId: number;
  districtName: string;
  displayName: string;
}

export interface CommunityItem {
  id: string;
  districtId: number;
  fullLabel: string;
}

export interface DailyActivity {
  day: string;
  pickedUp: number;
  transferredIn: number;
  transferredOut: number;
  delivered: number;
  people: number;
  households: number;
}

export interface StockItemView {
  imageId?:string|null;
  id: string;
  holderUserId: string;
  originReceiverId: string;
  originReceiverName: string;
  branchId: string;
  branchName: string;
  productId: string;
  barcode: string;
  productName: string;
  categoryCode: CategoryCode;
  categoryId: CategoryId;
  quantityPcs: number;
  weightPerUnitGrams: number;
  totalWeightGrams: number;
  receivedAt: string;
}

export interface CategoryWeights {
  dairy: number;
  bakery: number;
  beverage: number;
  meat: number;
  produce: number;
  other: number;
  coffee: number;
}

export interface DeliveryReportRow {
  id: string;
  deliveryCode: string;
  date: string;
  districtId: number;
  districtName: string;
  branch: string;
  weights: CategoryWeights;
  totalPieces: number;
  receiver: string;
  deliverer: string;
  totalWeight: number;
  totalWeightKg: number;
  co2SavedKg: number;
  vulnerablePeople: number;
  households: number;
  community: string;
  note: string;
}

export interface PickupLogRow {
  id: string;
  batchCode: string;
  date: string;
  branch: string;
  receiver: string;
  noGoodsFlag: boolean;
  foodSafetyPassed: boolean;
  totalPieces: number;
  totalWeightGrams: number;
  note: string;
}

export function getCategoryByCode(code: CategoryCode): CategoryMeta {
  return CATEGORIES.find((c) => c.code === code) ?? CATEGORIES[5];
}

export function getCategoryById(id: number): CategoryMeta {
  return CATEGORIES.find((c) => c.id === id) ?? CATEGORIES[5];
}

export function calculateCO2SavedKg(grams: number): number {
  return Number(((grams / 1000) * 1.9).toFixed(2));
}
