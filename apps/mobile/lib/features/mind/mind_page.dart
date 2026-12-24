import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/schema.g.dart';
import '../../app/providers.dart';
import '../../app/reloading.dart';
import '../../app/theme.dart';
import '../../domain/nights.dart';
import '../../i18n/day_names.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/line_chart.dart';
import '../nights/nights_store.dart';
import '../scores/recovery_page.dart';
import '../scores/scores_store.dart';
import '../time/time_page.dart';
import '../time/time_store.dart';
import '../today/sync_notice.dart';
import 'mind_store.dart';

const _entriesShown = 12;

/// The journal, and how the last weeks felt.
class MindPage extends ConsumerStatefulWidget {
  const MindPage({super.key});

  @override
  ConsumerState<MindPage> createState() => _MindPageState();
}

class _MindPageState extends ConsumerState<MindPage> with Reloading {
  /// The scores of today say whether the server has scores at all, and so whether there is a page about recovery.
  /// The time of today says the same of the page about time.
  @override
  Future<void> load() {
    final today = ref.read(sessionProvider).today();
    return (ref.read(mindProvider).load(), ref.read(nightsProvider).load(), ref.read(scoresProvider).load(today, today), ref.read(timeProvider).find()).wait;
  }

  /// The first words of an entry, for the list.
  String _preview(JournalEntry entry) => [entry.title ?? '', entry.body, ...entry.answers.values].firstWhere((text) => text.isNotEmpty, orElse: () => '');

  @override
  Widget build(BuildContext context) {
    final store = ref.watch(mindProvider);
    final content = ref.watch(contentProvider);
    final today = ref.watch(sessionProvider).today();
    final lastNight = ref.watch(nightsProvider).nights.lastOrNull;
    return PageBody(
      title: t('mind.title'),
      description: t('mind.lead'),
      onRefresh: load,
      children: [
        const SyncNotice(),
        if (store.errorKey case final problem?) Waiting(errorKey: problem, onRetry: load),
        AppCard(
          child: Gaps(16, [
            Heading(t('journal.title'), hint: t('journal.lead')),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final (index, template) in content.journal.values.indexed)
                  Btn(
                    template.name,
                    icon: index == 0 ? LucideIcons.pencil : null,
                    look: index == 0 ? Look.solid : Look.outline,
                    tone: index == 0 ? Tone.primary : Tone.neutral,
                    onPressed: () => context.push('/mind/journal/new?kind=${template.kind.wire}'),
                  ),
              ],
            ),
            if (store.entries.isNotEmpty)
              Rows([
                for (final entry in store.entries.take(_entriesShown))
                  InkWell(
                    key: ValueKey(entry.id),
                    onTap: () => context.push('/mind/journal/${entry.id}'),
                    child: Row(
                      spacing: 12,
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                '${capitalised(weekdayDayMonthShort(entry.date, today: today))} · ${content.journal[entry.kind]?.name ?? ''}',
                                style: context.smallMuted,
                              ),
                              Text(_preview(entry), style: context.body, maxLines: 1, overflow: TextOverflow.ellipsis),
                            ],
                          ),
                        ),
                        Icon(LucideIcons.chevronRight, size: 18, color: context.colors.dimmed),
                      ],
                    ),
                  ),
              ])
            else if (store.loaded)
              Text(t('journal.empty'), style: context.smallMuted),
          ]),
        ),
        AppCard(
          child: Gaps(12, [
            Heading(t('mind.mood.title')),
            if (store.checkins.length >= 2)
              LineChart(
                [
                  ChartSeries(
                    label: t('mind.mood.series'),
                    color: context.colors.mind,
                    points: [for (final checkin in store.checkins) (date: checkin.date, value: checkin.mood.toDouble())],
                  ),
                ],
                label: t('mind.mood.title'),
                unit: t('mind.mood.unit'),
                digits: 0,
                range: (1, 5),
              ),
            Text(t(store.checkins.length >= 2 ? 'mind.mood.note' : 'mind.mood.empty'), style: context.smallMuted),
          ]),
        ),
        AppCard(
          child: Heading(
            t('nights.title'),
            hint: lastNight == null
                ? t('nights.about')
                : '${capitalised(weekdayDayMonthShort(lastNight.date, today: today))}: ${nightText(NightNumber.asleep, lastNight.asleepMin.toDouble())}',
            trailing: Btn(
              t('nights.open'),
              semanticLabel: t('nights.openLabel'),
              look: Look.outline,
              tone: Tone.neutral,
              onPressed: () => context.push('/mind/sleep'),
            ),
          ),
        ),
        const RecoveryEntryCard(),
        AppCard(
          child: Heading(
            t('signals.title'),
            hint: t('signals.about'),
            trailing: Btn(
              t('signals.open'),
              semanticLabel: t('signals.openLabel'),
              look: Look.outline,
              tone: Tone.neutral,
              onPressed: () => context.push('/mind/signals'),
            ),
          ),
        ),
        const TimeEntryCard(),
      ],
    );
  }
}
