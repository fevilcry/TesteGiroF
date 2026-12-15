package br.com.gironarua.app;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.TimeZone;

final class ShiftReminderPlan {
    static final int PREPARE = 0;
    static final int WATER = 1;
    static final int MEAL = 2;
    static final int DAILY_CLOSE = 3;
    static final int KIND_COUNT = 4;
    static final long MINUTE = 60_000L;
    private static final long DAY = 24 * 60 * MINUTE;
    private static final long DAILY_CLOSE_WINDOW = 3 * 60 * MINUTE;

    static final class Event {
        final int kind;
        final long at;
        final long until;
        final String shiftDate;

        Event(int kind, long at, long until, String shiftDate) {
            this.kind = kind;
            this.at = at;
            this.until = until;
            this.shiftDate = shiftDate;
        }
    }

    private ShiftReminderPlan() {}

    static Event next(long now, TimeZone zone, int startMinutes, int endMinutes,
                      int weeklyDaysOff, Set<String> datesOff, String[] lastSent) {
        return next(
            now, zone, startMinutes, endMinutes, weeklyDaysOff, datesOff, lastSent,
            true, true, true, endMinutes
        );
    }

    static Event next(long now, TimeZone zone, int startMinutes, int endMinutes,
                      int weeklyDaysOff, Set<String> datesOff, String[] lastSent,
                      boolean workStartEnabled, boolean mealEnabled,
                      boolean dailyCloseEnabled, int dailyCloseMinutes) {
        if (weeklyDaysOff == 127) return null;
        if (!workStartEnabled && !mealEnabled && !dailyCloseEnabled) return null;

        boolean hasShiftHours =
            startMinutes >= 0 && startMinutes < 1440 &&
            endMinutes >= 0 && endMinutes < 1440 &&
            startMinutes != endMinutes;
        int resolvedCloseMinutes =
            (dailyCloseMinutes >= 0 && dailyCloseMinutes < 1440)
                ? dailyCloseMinutes
                : (endMinutes >= 0 && endMinutes < 1440 ? endMinutes : -1);

        boolean canScheduleShift = hasShiftHours && (workStartEnabled || mealEnabled);
        boolean canScheduleDailyClose = dailyCloseEnabled && resolvedCloseMinutes >= 0;
        if (!canScheduleShift && !canScheduleDailyClose) return null;

        Calendar date = Calendar.getInstance(zone);
        date.setTimeInMillis(now);
        setTime(date, 12 * 60);
        date.add(Calendar.DAY_OF_MONTH, -1);

        Event next = null;
        // Even with just one workday per week, each date off can skip at most one more week.
        int maxDays = (datesOff.size() + 2) * 7;
        for (int offset = 0; offset < maxDays; offset++, date.add(Calendar.DAY_OF_MONTH, 1)) {
            String shiftDate = dateKey(date);
            int dayOfWeek = date.get(Calendar.DAY_OF_WEEK) - Calendar.SUNDAY;
            if ((weeklyDaysOff & (1 << dayOfWeek)) != 0 || datesOff.contains(shiftDate)) continue;

            List<Event> candidates = new ArrayList<>(KIND_COUNT);
            long earliestCandidateForDay = Long.MAX_VALUE;

            if (canScheduleShift) {
                Calendar start = (Calendar) date.clone();
                Calendar end = (Calendar) date.clone();
                if (endMinutes < startMinutes) end.add(Calendar.DAY_OF_MONTH, 1);
                setTime(start, startMinutes);
                setTime(end, endMinutes);
                long startAt = start.getTimeInMillis();
                long endAt = end.getTimeInMillis();
                long duration = endAt - startAt;
                if (duration >= MINUTE) {
                    int phase = datePhase(date);
                    long water = withinShift(startAt, duration, 23 + phase * 17 / 10);
                    long meal = withinShift(startAt, duration, 72 - phase * 2);
                    if (workStartEnabled) {
                        long prepAt = startAt - 15 * MINUTE;
                        candidates.add(new Event(PREPARE, prepAt, startAt, shiftDate));
                        if (prepAt < earliestCandidateForDay) earliestCandidateForDay = prepAt;
                    }
                    if (mealEnabled) {
                        candidates.add(new Event(WATER, water, meal, shiftDate));
                        candidates.add(new Event(MEAL, meal, endAt, shiftDate));
                        if (water < earliestCandidateForDay) earliestCandidateForDay = water;
                    }
                }
            }

            if (canScheduleDailyClose) {
                Calendar close = (Calendar) date.clone();
                if (hasShiftHours && endMinutes < startMinutes && resolvedCloseMinutes < startMinutes) {
                    close.add(Calendar.DAY_OF_MONTH, 1);
                }
                setTime(close, resolvedCloseMinutes);
                long closeAt = close.getTimeInMillis();
                candidates.add(new Event(DAILY_CLOSE, closeAt, closeAt + DAILY_CLOSE_WINDOW, shiftDate));
                if (closeAt < earliestCandidateForDay) earliestCandidateForDay = closeAt;
            }

            for (Event event : candidates) {
                String sentDate = (lastSent != null && event.kind < lastSent.length)
                    ? lastSent[event.kind]
                    : "";
                if (event.at > now && !shiftDate.equals(sentDate)
                        && (next == null || event.at < next.at)) {
                    next = event;
                }
            }
            // Search one more shift date because its preparation can precede an overnight event.
            if (next != null && offset > 1 && earliestCandidateForDay != Long.MAX_VALUE
                    && next.at < earliestCandidateForDay) {
                return next;
            }
        }
        return next;
    }

    private static long withinShift(long start, long duration, int percentage) {
        long offset = duration * percentage / 100;
        if (duration >= 10 * MINUTE) offset = (offset / MINUTE) * MINUTE;
        return start + offset;
    }

    private static int datePhase(Calendar date) {
        Calendar utc = Calendar.getInstance(TimeZone.getTimeZone("UTC"));
        utc.clear();
        utc.set(date.get(Calendar.YEAR), date.get(Calendar.MONTH), date.get(Calendar.DAY_OF_MONTH));
        return Math.floorMod(utc.getTimeInMillis() / DAY, 10);
    }

    private static void setTime(Calendar date, int minutes) {
        date.set(Calendar.HOUR_OF_DAY, minutes / 60);
        date.set(Calendar.MINUTE, minutes % 60);
        date.set(Calendar.SECOND, 0);
        date.set(Calendar.MILLISECOND, 0);
    }

    private static String dateKey(Calendar date) {
        return String.format(Locale.US, "%04d-%02d-%02d",
            date.get(Calendar.YEAR), date.get(Calendar.MONTH) + 1, date.get(Calendar.DAY_OF_MONTH));
    }
}
