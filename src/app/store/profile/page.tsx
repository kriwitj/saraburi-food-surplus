'use client';

import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Check, GripVertical, Pencil, Phone, Plus, Store, X } from 'lucide-react';
import { ActionButton, Spinner } from '@/components/ActionButton';
import { useApp, type Shop } from '@/components/AppContext';
import { card, input, primary, useStoreSave } from '@/components/StoreShell';

type Staff = Shop['staff'][number];
type Sheet = { mode: 'add' } | { mode: 'edit' | 'status'; person: Staff };
const outline =
  'rounded-xl border border-slate-300 px-3 py-2.5 font-medium text-slate-700 disabled:opacity-50';

const normalizePhone = (value: string) => value.trim().replace(/[ ()-]/g, '');

function BranchPhone({ shop }: { shop: Shop }) {
  const [draft, setDraft] = useState<string | null>(null);
  const [acknowledged, setAcknowledged] = useState<{ previous: string; value: string } | null>(null);
  const { save, error, busy } = useStoreSave();
  const stored = shop.branch_phone ?? '';
  const baseline = acknowledged?.previous === stored ? acknowledged.value : stored;
  const phone = draft ?? baseline;
  const normalized = normalizePhone(phone);
  const dirty = normalized !== baseline;
  const valid = /^\+?\d{8,15}$/.test(normalized);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!dirty || !valid || busy) return;
    if (await save({ action: 'phone', phone: normalized }, 'บันทึกเบอร์สาขาเรียบร้อยแล้ว')) {
      setAcknowledged({ previous: stored, value: normalized });
      setDraft(null);
    }
  }

  return (
    <section className={card}>
      <div className="flex items-start gap-3 border-b border-slate-100 pb-3">
        <span className="shrink-0 rounded-xl bg-emerald-50 p-2.5 text-emerald-800">
          <Store size={20} aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="text-xs font-medium text-emerald-800">7-Eleven · รหัส {shop.branch_code}</p>
          <h2 className="mt-1 text-base font-bold break-words text-slate-900">{shop.branch_name}</h2>
        </div>
      </div>
      <form onSubmit={submit} className="space-y-3">
        <label className="block font-medium">
          เบอร์โทรหลักของสาขา
          <div className="relative mt-1">
            <Phone
              size={16}
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-500"
            />
            <input
              className={input + ' pl-9'}
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              maxLength={30}
              value={phone}
              disabled={busy}
              onChange={(event) => setDraft(event.target.value)}
            />
          </div>
        </label>
        {dirty && !valid && <p className="text-xs text-slate-600">กรอกเบอร์โทร 8–15 หลัก</p>}
        {error && (
          <p role="alert" className="text-rose-700">
            {error}
          </p>
        )}
        <ActionButton
          type="submit"
          disabled={!dirty || !valid}
          isLoading={busy}
          loadingText="กำลังบันทึก…"
          className={
            primary +
            ' inline-flex items-center justify-center gap-2 disabled:bg-slate-200 disabled:text-slate-700 disabled:opacity-100'
          }
        >
          {!dirty && baseline ? (
            <>
              <Check size={17} aria-hidden /> บันทึกแล้ว
            </>
          ) : (
            'บันทึกเบอร์สาขา'
          )}
        </ActionButton>
      </form>
    </section>
  );
}

function StaffSheet({ sheet, onClose }: { sheet: Sheet; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const { save, busy, error } = useStoreSave();
  const person = sheet.mode === 'add' ? undefined : sheet.person;
  const title =
    sheet.mode === 'add'
      ? 'เพิ่มผู้ติดต่อ'
      : sheet.mode === 'edit'
        ? 'แก้ไขผู้ติดต่อ'
        : sheet.person.is_active
          ? 'ปิดใช้งานผู้ติดต่อ'
          : 'เปิดใช้งานผู้ติดต่อ';
  const [reason, setReason] = useState('');

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    if (sheet.mode === 'status') {
      if (reason.trim().length < 8) return;
      if (
        await save(
          { action: 'staff_status', id: sheet.person.id, active: !sheet.person.is_active, reason },
          'อัปเดตสถานะผู้ติดต่อแล้ว',
        )
      )
        onClose();
      return;
    }
    if (
      await save(
        {
          action: 'staff',
          id: person?.id,
          name: fields.get('name'),
          phone: fields.get('phone'),
          active: person?.is_active ?? fields.has('active'),
        },
        person ? 'บันทึกข้อมูลผู้ติดต่อแล้ว' : 'เพิ่มผู้ติดต่อเรียบร้อยแล้ว',
      )
    )
      onClose();
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
      className="fixed inset-x-0 top-auto bottom-0 mx-auto mt-0 mb-0 max-h-[90dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-3xl bg-white p-0 text-slate-900 shadow-xl backdrop:bg-slate-950/55"
    >
      <form onSubmit={submit} className="space-y-4 p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))]">
        <div className="flex items-center justify-between gap-3">
          <h2 id={titleId} className="text-lg font-bold">
            {title}
          </h2>
          <button
            type="button"
            disabled={busy}
            className="grid size-11 place-items-center rounded-xl bg-slate-100 text-slate-700"
            aria-label="ปิด"
            onClick={onClose}
          >
            <X size={18} aria-hidden />
          </button>
        </div>
        <fieldset disabled={busy} className="space-y-3">
          {sheet.mode === 'status' ? (
            <>
              <p className="font-semibold">{sheet.person.staff_name}</p>
              <label className="block">
                เหตุผลเปลี่ยนสถานะผู้ติดต่อ
                <textarea
                  className={input}
                  required
                  minLength={8}
                  maxLength={500}
                  rows={3}
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                />
              </label>
            </>
          ) : (
            <>
              <label className="block">
                ชื่อเจ้าหน้าที่
                <input
                  className={input}
                  name="name"
                  required
                  maxLength={150}
                  defaultValue={person?.staff_name}
                />
              </label>
              <label className="block">
                เบอร์โทรเจ้าหน้าที่
                <input
                  className={input}
                  name="phone"
                  type="tel"
                  inputMode="tel"
                  required
                  maxLength={30}
                  defaultValue={person?.staff_phone}
                />
              </label>
              {sheet.mode === 'add' && (
                <label className="flex min-h-10 items-center gap-2">
                  <input type="checkbox" name="active" defaultChecked className="size-5 accent-emerald-700" />{' '}
                  เปิดใช้งาน
                </label>
              )}
            </>
          )}
        </fieldset>
        {error && (
          <p role="alert" className="text-rose-700">
            {error}
          </p>
        )}
        <div className="grid grid-cols-[auto_1fr] gap-2">
          <button type="button" disabled={busy} className={outline} onClick={onClose}>
            ยกเลิก
          </button>
          <ActionButton
            type="submit"
            isLoading={busy}
            className={primary}
            disabled={sheet.mode === 'status' && reason.trim().length < 8}
          >
            {sheet.mode === 'status' ? 'ยืนยัน' : 'บันทึกผู้ติดต่อ'}
          </ActionButton>
        </div>
      </form>
    </dialog>
  );
}

function ContactRow({
  person,
  index,
  disabled,
  open,
}: {
  person: Staff;
  index: number;
  disabled: boolean;
  open: (sheet: Sheet) => void;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id: person.id, disabled });

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`relative flex min-h-16 items-center gap-2 rounded-xl border px-1.5 py-1 ${
        isDragging
          ? 'z-10 border-emerald-400 bg-emerald-50 shadow-md'
          : person.is_active
            ? 'border-slate-200 bg-white'
            : 'border-slate-200 bg-slate-50'
      }`}
    >
      <button
        ref={setActivatorNodeRef}
        type="button"
        {...attributes}
        {...listeners}
        disabled={disabled}
        aria-label={'ลากจัดลำดับ ' + person.staff_name}
        className="grid size-11 shrink-0 touch-none cursor-grab place-items-center rounded-lg text-slate-500 focus-visible:outline-2 focus-visible:outline-emerald-600 active:cursor-grabbing disabled:opacity-45"
      >
        <GripVertical size={19} aria-hidden />
      </button>
      <span className="w-5 shrink-0 text-center text-xs font-semibold text-slate-500 tabular-nums">
        {index + 1}
      </span>
      <div className="min-w-0 flex-1 break-words">
        <p className={`font-semibold ${person.is_active ? 'text-slate-900' : 'text-slate-600'}`}>
          {person.staff_name}
        </p>
        <p className="mt-0.5 text-xs text-slate-600">{person.staff_phone}</p>
      </div>
      <button
        type="button"
        disabled={disabled}
        aria-label={'แก้ไข ' + person.staff_name}
        className="grid size-10 shrink-0 place-items-center rounded-lg text-emerald-800 hover:bg-emerald-50"
        onClick={() => open({ mode: 'edit', person })}
      >
        <Pencil size={16} aria-hidden />
      </button>
      <button
        type="button"
        role="switch"
        aria-checked={person.is_active}
        aria-label={'สถานะของ ' + person.staff_name}
        disabled={disabled}
        onClick={() => open({ mode: 'status', person })}
        className="grid h-11 w-11 shrink-0 place-items-center rounded-lg focus-visible:outline-2 focus-visible:outline-emerald-600"
      >
        <span
          aria-hidden
          className={`flex h-5 w-9 items-center rounded-full px-0.5 ${person.is_active ? 'justify-end bg-emerald-700' : 'justify-start bg-slate-400'}`}
        >
          <span className="size-4 rounded-full bg-white shadow-xs" />
        </span>
      </button>
    </li>
  );
}

export default function Profile() {
  const { data, refresh, showToast } = useApp();
  const shop = data!.shop!;
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [savingOrder, setSavingOrder] = useState(false);
  const [optimistic, setOptimistic] = useState<{ base: Staff[]; ids: string[] } | null>(null);
  const pending = useRef(false);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const showOptimistic = optimistic && (savingOrder || shop.staff === optimistic.base);
  const staffById = new Map(shop.staff.map((person) => [person.id, person]));
  const staff = showOptimistic
    ? optimistic.ids.flatMap((id) => {
        const person = staffById.get(id);
        return person ? [person] : [];
      })
    : shop.staff;
  const ids = staff.map((person) => person.id);

  async function reorder({ active, over }: DragEndEvent) {
    if (pending.current || !over || active.id === over.id) return;
    const from = ids.indexOf(String(active.id));
    const to = ids.indexOf(String(over.id));
    if (from < 0 || to < 0) return;
    const next = arrayMove(ids, from, to);
    pending.current = true;
    setSavingOrder(true);
    setOptimistic({ base: shop.staff, ids: next });
    try {
      const response = await fetch('/api/store/staff/reorder', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', 'x-sfs-actor-id': data!.activeUser.id },
        body: JSON.stringify({ ids: next, expectedIds: ids }),
      });
      if (!response.ok) {
        const body = await response.json();
        throw new Error(body.error || 'อัปเดตลำดับไม่สำเร็จ');
      }
      await refresh();
      showToast('อัปเดตลำดับผู้ติดต่อแล้ว');
    } catch (error) {
      setOptimistic(optimistic);
      await refresh();
      showToast(error instanceof Error ? error.message : 'อัปเดตลำดับไม่สำเร็จ', 'error');
    } finally {
      pending.current = false;
      setSavingOrder(false);
    }
  }

  return (
    <div className="space-y-4">
      <BranchPhone shop={shop} />
      <section className={card} aria-labelledby="store-staff-title">
        <div className="flex items-center justify-between gap-2">
          <h2 id="store-staff-title" className="font-bold text-slate-900">
            ผู้ติดต่อสาขา
          </h2>
          <button
            type="button"
            disabled={savingOrder}
            onClick={() => setSheet({ mode: 'add' })}
            className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-xl bg-emerald-700 px-2.5 text-xs font-semibold text-white disabled:opacity-45"
          >
            <Plus size={16} aria-hidden /> เพิ่มผู้ติดต่อ
          </button>
        </div>
        {savingOrder && (
          <p role="status" className="flex items-center gap-2 text-xs font-medium text-emerald-800">
            <Spinner /> กำลังอัปเดตลำดับ…
          </p>
        )}
        {staff.length ? (
          <DndContext
            id="store-staff-order"
            sensors={sensors}
            collisionDetection={closestCenter}
            accessibility={{
              screenReaderInstructions: {
                draggable:
                  'กด Space เพื่อเริ่มย้าย ใช้ลูกศรขึ้นหรือลง กด Space เพื่อวาง หรือ Escape เพื่อยกเลิก',
              },
            }}
            onDragEnd={reorder}
          >
            <SortableContext items={ids} strategy={verticalListSortingStrategy}>
              <ol aria-label="ลำดับผู้ติดต่อ" className="space-y-2 motion-reduce:[&_li]:!transition-none">
                {staff.map((person, index) => (
                  <ContactRow
                    key={person.id}
                    person={person}
                    index={index}
                    disabled={savingOrder || !!sheet}
                    open={setSheet}
                  />
                ))}
              </ol>
            </SortableContext>
          </DndContext>
        ) : (
          <p className="rounded-xl bg-slate-50 p-3 text-slate-600">ยังไม่มีผู้ติดต่อ</p>
        )}
      </section>
      {sheet && <StaffSheet sheet={sheet} onClose={() => setSheet(null)} />}
    </div>
  );
}
