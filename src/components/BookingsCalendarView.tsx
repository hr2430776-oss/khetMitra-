import React, { useState } from 'react';
import { Booking } from '../types.ts';
import { useLanguage } from '../context/LanguageContext.tsx';
import {
  ChevronLeft,
  ChevronRight,
  Calendar as CalendarIcon,
  Clock,
  MapPin,
  Tractor,
  CheckCircle2,
  FileText,
  Plus,
} from 'lucide-react';

interface BookingsCalendarViewProps {
  bookings: Booking[];
  onSelectBookingReceipt: (booking: Booking) => void;
  onBookForDate: (dateStr: string) => void;
}

export const BookingsCalendarView: React.FC<BookingsCalendarViewProps> = ({
  bookings,
  onSelectBookingReceipt,
  onBookForDate,
}) => {
  const { language } = useLanguage();

  const [currentDate, setCurrentDate] = useState<Date>(() => {
    if (bookings.length > 0 && bookings[0].scheduledDate) {
      const bDate = new Date(bookings[0].scheduledDate + 'T00:00:00');
      if (!isNaN(bDate.getTime())) return bDate;
    }
    return new Date();
  });

  const [selectedDateStr, setSelectedDateStr] = useState<string | null>(() => {
    if (bookings.length > 0 && bookings[0].scheduledDate) {
      return bookings[0].scheduledDate;
    }
    return new Date().toISOString().split('T')[0];
  });

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const monthNamesEn = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];

  const monthNamesHi = [
    'जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून',
    'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर',
  ];

  const dayLabels = [
    { en: 'Sun', hi: 'रवि' },
    { en: 'Mon', hi: 'सोम' },
    { en: 'Tue', hi: 'मंगल' },
    { en: 'Wed', hi: 'बुध' },
    { en: 'Thu', hi: 'गुरु' },
    { en: 'Fri', hi: 'शुक्र' },
    { en: 'Sat', hi: 'शनि' },
  ];

  const prevMonth = () => setCurrentDate(new Date(year, month - 1, 1));
  const nextMonth = () => setCurrentDate(new Date(year, month + 1, 1));
  const goToToday = () => {
    const today = new Date();
    setCurrentDate(new Date(today.getFullYear(), today.getMonth(), 1));
    setSelectedDateStr(today.toISOString().split('T')[0]);
  };

  const firstDayOfMonth = new Date(year, month, 1).getDay();
  const daysInCurrentMonth = new Date(year, month + 1, 0).getDate();
  const daysInPrevMonth = new Date(year, month, 0).getDate();

  const calendarDays: Array<{
    dayNumber: number;
    dateStr: string;
    isCurrentMonth: boolean;
    isToday: boolean;
    bookings: Booking[];
  }> = [];

  const todayStr = new Date().toISOString().split('T')[0];
  const bookingsByDate: Record<string, Booking[]> = {};
  bookings.forEach((b) => {
    const d = b.scheduledDate;
    if (!bookingsByDate[d]) bookingsByDate[d] = [];
    bookingsByDate[d].push(b);
  });

  for (let i = firstDayOfMonth - 1; i >= 0; i--) {
    const dayNum = daysInPrevMonth - i;
    const prevM = month === 0 ? 11 : month - 1;
    const prevY = month === 0 ? year - 1 : year;
    const dStr = `${prevY}-${String(prevM + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
    calendarDays.push({
      dayNumber: dayNum,
      dateStr: dStr,
      isCurrentMonth: false,
      isToday: dStr === todayStr,
      bookings: bookingsByDate[dStr] || [],
    });
  }

  for (let day = 1; day <= daysInCurrentMonth; day++) {
    const dStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    calendarDays.push({
      dayNumber: day,
      dateStr: dStr,
      isCurrentMonth: true,
      isToday: dStr === todayStr,
      bookings: bookingsByDate[dStr] || [],
    });
  }

  const remainingCells = (7 - (calendarDays.length % 7)) % 7;
  for (let day = 1; day <= remainingCells; day++) {
    const nextM = month === 11 ? 0 : month + 1;
    const nextY = month === 11 ? year + 1 : year;
    const dStr = `${nextY}-${String(nextM + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    calendarDays.push({
      dayNumber: day,
      dateStr: dStr,
      isCurrentMonth: false,
      isToday: dStr === todayStr,
      bookings: bookingsByDate[dStr] || [],
    });
  }

  const selectedDateBookings = selectedDateStr ? bookingsByDate[selectedDateStr] || [] : [];
  const monthPrefix = `${year}-${String(month + 1).padStart(2, '0')}`;
  const bookingsInThisMonth = bookings.filter((b) => b.scheduledDate.startsWith(monthPrefix));

  const getStatusDotClass = (status: Booking['status']) => {
    switch (status) {
      case 'Verified':
        return 'bg-emerald-500';
      case 'In-Progress':
        return 'bg-amber-500';
      case 'Confirmed':
        return 'bg-blue-500';
      case 'Completed':
        return 'bg-purple-500';
      default:
        return 'bg-slate-400';
    }
  };

  const getStatusBadgeClass = (status: Booking['status']) => {
    switch (status) {
      case 'Verified':
        return 'bg-emerald-100 text-emerald-800 border-emerald-300';
      case 'In-Progress':
        return 'bg-amber-100 text-amber-800 border-amber-300';
      case 'Confirmed':
        return 'bg-blue-100 text-blue-800 border-blue-300';
      case 'Completed':
        return 'bg-purple-100 text-purple-800 border-purple-300';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-300';
    }
  };

  return (
    <div className="space-y-5">
      {/* Neumorphic Calendar Container */}
      <div className="neu-card rounded-3xl overflow-hidden">
        {/* Glass Dark Header */}
        <div className="p-4 sm:p-5 bg-gradient-to-r from-slate-900 via-emerald-950 to-slate-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
              <CalendarIcon className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg sm:text-xl font-extrabold text-white">
                {language === 'hi' ? monthNamesHi[month] : monthNamesEn[month]} {year}
              </h3>
              <p className="text-xs text-slate-300 tabular-nums">
                {language === 'hi'
                  ? `इस महीने ${bookingsInThisMonth.length} बुकिंग`
                  : `${bookingsInThisMonth.length} scheduled this month`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={goToToday}
              className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold border border-white/15 transition cursor-pointer"
            >
              {language === 'hi' ? 'आज' : 'Today'}
            </button>

            <div className="flex items-center gap-1 bg-white/10 rounded-xl p-1 border border-white/15">
              <button
                type="button"
                onClick={prevMonth}
                className="min-w-[36px] min-h-[36px] rounded-lg hover:bg-white/15 text-slate-200 hover:text-white flex items-center justify-center transition cursor-pointer"
                aria-label="Previous Month"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={nextMonth}
                className="min-w-[36px] min-h-[36px] rounded-lg hover:bg-white/15 text-slate-200 hover:text-white flex items-center justify-center transition cursor-pointer"
                aria-label="Next Month"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Day Labels */}
        <div className="grid grid-cols-7 border-b border-slate-200/80 bg-white/60 text-center py-2.5 text-[11px] sm:text-xs font-bold text-slate-600">
          {dayLabels.map((day, idx) => (
            <div key={idx} className={idx === 0 || idx === 6 ? 'text-emerald-700' : ''}>
              {language === 'hi' ? day.hi : day.en}
            </div>
          ))}
        </div>

        {/* 7-Column Responsive Calendar Grid */}
        <div className="grid grid-cols-7 divide-x divide-y divide-slate-200/60 bg-white/40">
          {calendarDays.map((cell, idx) => {
            const isSelected = selectedDateStr === cell.dateStr;
            const hasBookings = cell.bookings.length > 0;

            return (
              <button
                key={idx}
                type="button"
                onClick={() => setSelectedDateStr(cell.dateStr)}
                className={`min-h-[54px] sm:min-h-[96px] p-1 sm:p-2 transition cursor-pointer flex flex-col justify-between text-left ${
                  !cell.isCurrentMonth
                    ? 'bg-slate-100/40 text-slate-400'
                    : isSelected
                    ? 'bg-emerald-50 ring-2 ring-emerald-600 ring-inset text-slate-900 font-bold'
                    : 'bg-white/70 hover:bg-white text-slate-800'
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <span
                    className={`text-[11px] sm:text-xs font-bold w-6 h-6 rounded-full flex items-center justify-center tabular-nums ${
                      cell.isToday
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : isSelected
                        ? 'bg-emerald-700 text-white'
                        : ''
                    }`}
                  >
                    {cell.dayNumber}
                  </span>

                  {/* Mobile Dot Indicator */}
                  {hasBookings && (
                    <span className="flex items-center gap-0.5 sm:hidden">
                      {cell.bookings.slice(0, 3).map((b) => (
                        <span
                          key={b.id}
                          className={`w-1.5 h-1.5 rounded-full ${getStatusDotClass(b.status)}`}
                        />
                      ))}
                    </span>
                  )}
                </div>

                {/* Desktop Booking Chips */}
                <div className="hidden sm:block space-y-1 my-1 w-full overflow-hidden">
                  {cell.bookings.slice(0, 2).map((b) => (
                    <div
                      key={b.id}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-semibold truncate border ${getStatusBadgeClass(
                        b.status
                      )}`}
                    >
                      {b.serviceType.split(' ')[0]} • {b.acresOrHours}
                    </div>
                  ))}
                  {cell.bookings.length > 2 && (
                    <span className="text-[9px] font-bold text-emerald-700 block text-right">
                      +{cell.bookings.length - 2}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Legend */}
        <div className="p-3 bg-white/60 border-t border-slate-200/70 flex flex-wrap items-center gap-3 sm:gap-4 text-[11px] text-slate-600">
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
            {language === 'hi' ? 'सत्यापित' : 'Verified'}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
            {language === 'hi' ? 'स्वीकृत' : 'Confirmed'}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
            {language === 'hi' ? 'कार्य चालू' : 'In-Progress'}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-slate-400" />
            {language === 'hi' ? 'लंबित' : 'Pending'}
          </span>
        </div>
      </div>

      {/* Selected Date Panel */}
      {selectedDateStr && (
        <div className="neu-card rounded-3xl p-4 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200/80">
            <div>
              <div className="flex items-center gap-2">
                <CalendarIcon className="w-5 h-5 text-emerald-700 shrink-0" />
                <h4 className="text-sm sm:text-base font-extrabold text-slate-900">
                  {new Date(selectedDateStr + 'T00:00:00').toLocaleDateString(
                    language === 'hi' ? 'hi-IN' : 'en-IN',
                    {
                      weekday: 'short',
                      year: 'numeric',
                      month: 'short',
                      day: 'numeric',
                    }
                  )}
                </h4>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {language === 'hi'
                  ? 'इस तारीख पर निर्धारित मशीनरी बुकिंग'
                  : 'Scheduled machinery services on this date'}
              </p>
            </div>

            <button
              type="button"
              onClick={() => onBookForDate(selectedDateStr)}
              className="min-h-[44px] px-4 py-2 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{language === 'hi' ? 'इस तारीख के लिए बुक करें' : 'Book for This Date'}</span>
            </button>
          </div>

          {selectedDateBookings.length === 0 ? (
            <div className="text-center py-6 text-slate-500 space-y-1.5">
              <Tractor className="w-9 h-9 mx-auto opacity-40" />
              <p className="text-xs font-semibold text-slate-700">
                {language === 'hi'
                  ? 'इस तारीख पर कोई बुकिंग नहीं है।'
                  : 'No machinery bookings scheduled on this date.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {selectedDateBookings.map((b) => (
                <div
                  key={b.id}
                  className="glass-card rounded-2xl p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-xs text-slate-800">{b.id}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${getStatusBadgeClass(
                            b.status
                          )}`}
                        >
                          {b.status}
                        </span>
                      </div>
                      <h5 className="font-bold text-sm text-slate-900 mt-1">{b.serviceType}</h5>
                      <span className="text-xs text-slate-500 tabular-nums">
                        {b.acresOrHours} {b.unit} • {b.scheduledSlot}
                      </span>
                    </div>

                    <div className="text-right tabular-nums">
                      <span className="text-base font-black text-emerald-800">
                        ₹
                        {(
                          b.verification?.actualAmountCharged || b.finalEstimatedAmount
                        ).toLocaleString('en-IN')}
                      </span>
                      <span className="block text-[10px] text-emerald-700 font-semibold">
                        {b.tierDiscountPercent}% OFF
                      </span>
                    </div>
                  </div>

                  <div className="text-xs text-slate-600 neu-inset p-2.5 rounded-xl space-y-1">
                    <p className="flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{b.fieldAddress}</span>
                    </p>
                    {b.assignedOperator && (
                      <p className="flex items-center gap-1.5 text-slate-700 font-medium">
                        <Tractor className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span className="truncate">
                          {b.assignedOperator.equipmentModel} • {b.assignedOperator.name}
                        </span>
                      </p>
                    )}
                    {b.verification && (
                      <p className="flex items-center gap-1.5 text-emerald-800 font-semibold pt-1 border-t border-slate-200/70">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span className="truncate">
                          {b.verification.receiptNo} • {b.verification.verifiedBy}
                        </span>
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-1 text-xs">
                    <span className="text-[11px] text-slate-500 flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      <span>{b.scheduledSlot}</span>
                    </span>

                    <button
                      type="button"
                      onClick={() => onSelectBookingReceipt(b)}
                      className="min-h-[38px] px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-xs font-bold text-emerald-800 flex items-center gap-1 cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>{language === 'hi' ? 'रसीद देखें' : 'View Receipt'}</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
