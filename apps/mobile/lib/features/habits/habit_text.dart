import '../../api/schema.g.dart';
import '../../domain/words.dart';
import '../../i18n/texts.dart';

String weekdayList(List<int> days) => ([...days]..sort()).map(weekdayShort).join(', ');

/// "Codziennie", "pon., śr., pt." or "3 razy w tygodniu".
String scheduleLabel(HabitSchedule schedule) => switch (schedule) {
  HabitScheduleDaily() => t('habits.schedules.daily'),
  HabitScheduleWeekdays(:final days) => weekdayList(days),
  HabitScheduleTimesPerWeek(:final times) => t('habits.form.timesOption', {}, times),
};
