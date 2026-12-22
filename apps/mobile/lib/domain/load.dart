/// How a load is shown. The load itself is worked out only by the server
/// (packages/shared/src/domain/load.ts) and that rule has no version here, on purpose: the phone shows
/// what the server answers. This is what apps/web/app/utils/load.ts holds, and the numbers of the rule
/// that the texts name.
library;

import '../api/schema.g.dart';
import 'basics.dart';
import 'dates.dart';
import 'words.dart';

/// How many days of load are shown at once: those that end on the chosen one.
const loadDays = 30;

/// A day is a whole one when this many minutes of it were measured outside the night.
const wholeDayMin = 10 * 60;

/// The resting pulse takes no fewer nights with a pulse than this.
const restingMinNights = 3;

/// Of how many whole days the mean of the last seven must be at least, and that of the three weeks before them.
const recentMinDays = 5;
const beforeMinDays = 10;

/// A highest pulse a person may give of themselves.
const (int, int) ownHighestRange = (100, 230);

/// The zones of effort, from the lightest.
enum EffortZone { light, moderate, vigorous, nearMax }

/// The first of the days shown with a day.
LocalDate loadFrom(LocalDate to) => addDays(to, 1 - loadDays);

/// A zone with its minutes, and its part of the time spent in any zone, from 0 to 1.
typedef ZonePart = ({EffortZone zone, double minutes, double share});

/// The zones in their order, from the lightest effort, each with its minutes.
List<ZonePart> zoneParts(ZoneMinutes zoneMin) {
  final minutes = [zoneMin.light, zoneMin.moderate, zoneMin.vigorous, zoneMin.nearMax];
  final all = minutes.fold(0.0, (sum, value) => sum + value);
  return [for (final zone in EffortZone.values) (zone: zone, minutes: minutes[zone.index], share: all > 0 ? minutes[zone.index] / all : 0.0)];
}

/// A load or a number of minutes as it is shown: whole from ten on, with one decimal place below.
String amountText(num value) => formatDecimal(value, jsRound(value * 10.0) < 100 ? 1 : 0);

/// A day with a number, and which of the days shown it is, from 0.
typedef LoadBar = ({LocalDate date, int index, double load, double measuredMin, bool whole});

/// The days between two that have a number, each with its place among them.
List<LoadBar> loadBars(List<LoadDay> days, LocalDate from, LocalDate to) => [
  for (final LoadDay(:date, :load, :measuredMin, :whole) in days)
    if (load != null && date >= from && date <= to) (date: date, index: diffDays(from, date), load: load, measuredMin: measuredMin, whole: whole),
];
