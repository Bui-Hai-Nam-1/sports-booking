
import { useCallback, useMemo, useState } from 'react';
import type { SlotStatus } from '../types/booking';

export interface MultiCourtBookableSlot {
  startAt: string;
  endAt: string;
  price: number;
  status: SlotStatus;
}

export type CourtSlotSelections = Record<
  string,
  MultiCourtBookableSlot[]
>;

export function useMultiCourtSlotSelection(maxSlots = 12) {
  const [selections, setSelections] = useState<CourtSlotSelections>({});
  const [selectionNotice, setSelectionNotice] = useState<string | null>(null);

  const toggleSlot = useCallback(
    (courtId: string, slot: MultiCourtBookableSlot) => {
      if (slot.status !== 'AVAILABLE') {
        setSelectionNotice('Chỉ có thể chọn khung giờ đang trống.');
        return;
      }

      setSelectionNotice(null);

      setSelections((previous) => {
        const current = [...(previous[courtId] ?? [])].sort(
          (a, b) =>
            new Date(a.startAt).getTime() -
            new Date(b.startAt).getTime(),
        );

        const existingIndex = current.findIndex(
          (item) => item.startAt === slot.startAt,
        );

        let next: MultiCourtBookableSlot[];

        if (existingIndex !== -1) {
          if (
            existingIndex === 0 ||
            existingIndex === current.length - 1
          ) {
            next = current.filter((_, index) => index !== existingIndex);
          } else {
            next = [slot];
          }
        } else if (current.length === 0) {
          next = [slot];
        } else {
          const firstStart = new Date(current[0].startAt).getTime();
          const lastEnd = new Date(
            current[current.length - 1].endAt,
          ).getTime();

          const slotStart = new Date(slot.startAt).getTime();
          const slotEnd = new Date(slot.endAt).getTime();

          const adjacentBefore = slotEnd === firstStart;
          const adjacentAfter = slotStart === lastEnd;

          if (!adjacentBefore && !adjacentAfter) {
            next = [slot];
          } else if (current.length >= maxSlots) {
            setSelectionNotice(
              `Tối đa ${maxSlots} khung giờ liên tiếp cho mỗi sân.`,
            );
            return previous;
          } else {
            next = adjacentBefore
              ? [slot, ...current]
              : [...current, slot];
          }
        }

        const updated = { ...previous };

        if (next.length === 0) {
          delete updated[courtId];
        } else {
          updated[courtId] = next;
        }

        return updated;
      });
    },
    [maxSlots],
  );

  const isSelected = useCallback(
    (courtId: string, slot: MultiCourtBookableSlot) =>
      (selections[courtId] ?? []).some(
        (item) => item.startAt === slot.startAt,
      ),
    [selections],
  );

  const clearCourtSelection = useCallback((courtId: string) => {
    setSelections((previous) => {
      const updated = { ...previous };
      delete updated[courtId];
      return updated;
    });
    setSelectionNotice(null);
  }, []);

  const clearAllSelections = useCallback(() => {
    setSelections({});
    setSelectionNotice(null);
  }, []);

  const selectedCourtCount = Object.keys(selections).length;

  const totalSlotCount = Object.values(selections).reduce(
    (total, slots) => total + slots.length,
    0,
  );

  const totalPrice = useMemo(
    () =>
      Object.values(selections).reduce(
        (total, slots) =>
          total +
          slots.reduce((sum, slot) => sum + slot.price, 0),
        0,
      ),
    [selections],
  );

  const hasSelection = selectedCourtCount > 0;

  return {
    selections,
    selectionNotice,
    selectedCourtCount,
    totalSlotCount,
    totalPrice,
    hasSelection,
    toggleSlot,
    isSelected,
    clearCourtSelection,
    clearAllSelections,
  };
}
