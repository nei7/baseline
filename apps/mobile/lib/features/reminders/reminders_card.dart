import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/schema.g.dart';
import '../../app/reloading.dart';
import '../../app/theme.dart';
import '../../domain/reminders.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/inputs.dart';
import '../../widgets/overlays.dart';
import 'reminder_keeper.dart';

/// Where the hour stands when a reminder is first switched on.
const _first = {ReminderKind.plan: '08:00', ReminderKind.workout: '16:00', ReminderKind.checkin: '20:30'};

/// Reminders: which, when, and whether this phone shows them. All of them are off until asked for.
class RemindersCard extends ConsumerStatefulWidget {
  const RemindersCard({super.key});

  @override
  ConsumerState<RemindersCard> createState() => _RemindersCardState();
}

class _RemindersCardState extends ConsumerState<RemindersCard> with Reloading {
  bool _busy = false;

  @override
  Future<void> load() => ref.read(reminderKeeperProvider).load();

  Future<void> _attempt(Future<void> Function() action) async {
    setState(() => _busy = true);
    try {
      await action();
    } on Object catch (error) {
      toastProblem(error);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final keeper = ref.watch(reminderKeeperProvider);
    final settings = keeper.settings;
    final habits = keeper.habits ?? const HabitReminders(on: false, names: false);
    void set(ReminderKind kind, String? time) => _attempt(() => keeper.save(settings!.withTime(kind, time)));

    return AppCard(
      child: Gaps(16, [
        Heading(t('reminders.title'), hint: t('reminders.lead')),
        if (settings == null)
          Waiting(errorKey: keeper.errorKey, onRetry: load)
        else ...[
          for (final kind in ReminderKind.values)
            Gaps(8, [
              SwitchRow(
                t('reminders.kinds.${kind.name}.name'),
                description: t('reminders.kinds.${kind.name}.when'),
                value: settings.timeOf(kind) != null,
                onChanged: _busy ? null : (on) => set(kind, on ? _first[kind] : null),
              ),
              if (settings.timeOf(kind) case final time?)
                Align(
                  alignment: Alignment.centerLeft,
                  child: SizedBox(
                    width: 140,
                    child: TimeBox(
                      value: time,
                      label: t('reminders.hour', {'name': t('reminders.kinds.${kind.name}.name')}),
                      onChanged: (time) => set(kind, time ?? _first[kind]),
                    ),
                  ),
                ),
            ]),
          SwitchRow(
            t('reminders.habits.name'),
            description: t('reminders.habits.when'),
            value: habits.on,
            // The names are agreed to each time anew, with the warning in view.
            onChanged: _busy ? null : (on) => _attempt(() => keeper.saveHabits(HabitReminders(on: on, names: false))),
          ),
          if (habits.on)
            Container(
              margin: const EdgeInsets.only(left: 12),
              padding: const EdgeInsets.only(left: 12),
              decoration: BoxDecoration(
                border: Border(left: BorderSide(color: context.colors.border)),
              ),
              child: SwitchRow(
                t('reminders.habits.names'),
                description: t('reminders.habits.namesWarning'),
                value: habits.names,
                onChanged: _busy ? null : (names) => _attempt(() => keeper.saveHabits(HabitReminders(on: true, names: names))),
              ),
            ),
          const Divider(),
          if (keeper.here) ...[
            Text(t('reminders.here'), style: context.small),
            Text(t('reminders.onPhone'), style: context.smallMuted),
            Text(t('reminders.buttons'), style: context.smallMuted),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                Btn(t('reminders.test'), look: Look.outline, tone: Tone.neutral, small: true, onPressed: _busy ? null : () => _attempt(keeper.tryOut)),
                Btn(t('reminders.switchOff'), look: Look.ghost, tone: Tone.neutral, small: true, onPressed: _busy ? null : () => _attempt(keeper.switchOff)),
              ],
            ),
          ] else ...[
            Text(t('reminders.notHere'), style: context.smallMuted),
            Align(
              alignment: Alignment.centerLeft,
              child: Btn(
                t('reminders.switchOn'),
                icon: LucideIcons.bell,
                look: Look.soft,
                loading: _busy,
                onPressed: () => _attempt(() async {
                  if (!await keeper.switchOn()) toast(t('reminders.denied'), body: t('reminders.deniedBody'), icon: LucideIcons.bellOff);
                }),
              ),
            ),
          ],
        ],
      ]),
    );
  }
}
