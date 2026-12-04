import { createSlice } from '@reduxjs/toolkit';
import type { PayloadAction } from '@reduxjs/toolkit';

export type DateRangePreset = 'today' | '7days' | '30days' | 'thisMonth' | 'custom';

export interface DashboardFiltersState {
  preset: DateRangePreset;
  from: string;
  to: string;
  selectedVenueId: string;
  groupBy: 'day' | 'month';
}


function getInitialDates(
  preset: DateRangePreset,
): { from: string; to: string } {
  const now = new Date();

  // Đầu ngày và cuối ngày theo múi giờ địa phương.
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    0, 0, 0, 0,
  );

  const endOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    23, 59, 59, 999,
  );

  let fromDate: Date;

  switch (preset) {
    case 'today':
      fromDate = startOfToday;
      break;

    case '7days':
      fromDate = new Date(startOfToday);
      fromDate.setDate(fromDate.getDate() - 6);
      break;

    case '30days':
      fromDate = new Date(startOfToday);
      fromDate.setDate(fromDate.getDate() - 29);
      break;

    case 'thisMonth':
      fromDate = new Date(
        now.getFullYear(),
        now.getMonth(),
        1,
        0, 0, 0, 0,
      );
      break;

    default:
      fromDate = new Date(startOfToday);
      fromDate.setDate(fromDate.getDate() - 29);
      break;
  }

  return {
    from: fromDate.toISOString(),
    to: endOfToday.toISOString(),
  };
}


const initialDates = getInitialDates('30days');

const initialState: DashboardFiltersState = {
  preset: '30days',
  from: initialDates.from,
  to: initialDates.to,
  selectedVenueId: '',
  groupBy: 'day',
};

export const dashboardFiltersSlice = createSlice({
  name: 'dashboardFilters',
  initialState,
  reducers: {
    setPreset: (state, action: PayloadAction<DateRangePreset>) => {
      state.preset = action.payload;
      if (action.payload !== 'custom') {
        const { from, to } = getInitialDates(action.payload);
        state.from = from;
        state.to = to;
      }
    },
    setCustomDates: (state, action: PayloadAction<{ from: string; to: string }>) => {
      state.preset = 'custom';
      state.from = action.payload.from;
      state.to = action.payload.to;
    },
    setSelectedVenueId: (state, action: PayloadAction<string>) => {
      state.selectedVenueId = action.payload;
    },
    setGroupBy: (state, action: PayloadAction<'day' | 'month'>) => {
      state.groupBy = action.payload;
    },
    resetFilters: (state) => {
      const dates = getInitialDates('30days');
      state.preset = '30days';
      state.from = dates.from;
      state.to = dates.to;
      state.selectedVenueId = '';
      state.groupBy = 'day';
    },
  },
});

export const {
  setPreset,
  setCustomDates,
  setSelectedVenueId,
  setGroupBy,
  resetFilters,
} = dashboardFiltersSlice.actions;

export const dashboardFiltersReducer = dashboardFiltersSlice.reducer;
