import {
  ArrowLeftRight,
  BarChart3,
  Boxes,
  ClipboardList,
  FileSpreadsheet,
  HandHeart,
  MapPin,
  PackagePlus,
  ShieldCheck,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { UserRole } from '@/lib/types';

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  roles: readonly UserRole[];
  badge?: 'pendingProducts';
}

interface NavGroup {
  id: string;
  label: string;
  items: readonly NavItem[];
}

const adminRoles = ['DISTRICT_ADMIN', 'PROVINCE_ADMIN'] as const;
const provinceRoles = ['PROVINCE_ADMIN'] as const;
const operationRoles = ['RECEIVER', 'SENDER', 'BOTH', ...adminRoles] as const;
const receiveRoles = ['RECEIVER', 'BOTH', ...adminRoles] as const;
const deliverRoles = ['SENDER', 'BOTH', ...adminRoles] as const;

export const NAV_GROUPS: readonly NavGroup[] = [
  {
    id: 'overview',
    label: 'ภาพรวมและรายงาน',
    items: [
      { href: '/admin/dashboard', label: 'ภาพรวมการดำเนินงาน', icon: BarChart3, roles: adminRoles },
      { href: '/admin/reports', label: 'รายงานและ Export Excel', icon: FileSpreadsheet, roles: adminRoles },
    ],
  },
  {
    id: 'operations',
    label: 'งานปฏิบัติการ',
    items: [
      { href: '/operations/stock', label: 'สต็อกของฉัน', icon: Boxes, roles: operationRoles },
      { href: '/operations/receive', label: 'บันทึกรับอาหาร', icon: PackagePlus, roles: receiveRoles },
      { href: '/operations/transfer', label: 'โอนสต็อก', icon: ArrowLeftRight, roles: receiveRoles },
      { href: '/operations/deliver', label: 'ส่งมอบ', icon: HandHeart, roles: deliverRoles },
      { href: '/operations/history', label: 'ประวัติของฉัน', icon: ClipboardList, roles: operationRoles },
    ],
  },
  {
    id: 'administration',
    label: 'การตรวจสอบและข้อมูลหลัก',
    items: [
      {
        href: '/admin/transactions',
        label: 'ตรวจสอบรายการและหลักฐาน',
        icon: ClipboardList,
        roles: adminRoles,
      },
      { href: '/admin/logs', label: 'บันทึกเหตุการณ์ระบบ', icon: ShieldCheck, roles: adminRoles },
      {
        href: '/admin/products',
        label: 'สินค้าและบาร์โค้ด',
        icon: Boxes,
        roles: provinceRoles,
        badge: 'pendingProducts',
      },
      { href: '/admin/users', label: 'ผู้ใช้และสิทธิ์', icon: Users, roles: provinceRoles },
      { href: '/admin/locations', label: 'สาขาและพื้นที่', icon: MapPin, roles: provinceRoles },
    ],
  },
];

export function visibleNavGroups(role: UserRole) {
  return NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => item.roles.includes(role)),
  })).filter((group) => group.items.length > 0);
}

export function isActiveNavItem(path: string, href: string) {
  return path === href || path.startsWith(href + '/');
}
