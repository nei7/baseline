import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/schema.g.dart';
import '../../app/providers.dart';
import '../../app/reloading.dart';
import '../../app/theme.dart';
import '../../i18n/day_names.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/line_chart.dart';
import '../../widgets/more.dart';
import '../today/sync_notice.dart';
import 'mind_store.dart';

const _entriesShown = 12;

/// The journal, how the last weeks felt, the questionnaires and the safety plan in one place.
class MindPage extends ConsumerStatefulWidget {
  const MindPage({super.key});

  @override
  ConsumerState<MindPage> createState() => _MindPageState();
}

class _MindPageState extends ConsumerState<MindPage> with Reloading {
  @override
  Future<void> load() => ref.read(mindProvider).load();

  /// The first words of an entry, for the list.
  String _preview(JournalEntry entry) => [entry.title ?? '', entry.body, ...entry.answers.values].firstWhere((text) => text.isNotEmpty, orElse: () => '');

  @override
  Widget build(BuildContext context) {
    final store = ref.watch(mindProvider);
    final content = ref.watch(contentProvider);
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
                              Text('${capitalised(weekdayDayMonthShort(entry.date))} · ${content.journal[entry.kind]?.name ?? ''}', style: context.smallMuted),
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
          child: Gaps(12, [
            Heading(t('questionnaires.title'), hint: t('questionnaires.lead')),
            Rows([for (final questionnaire in content.questionnaires.values) _questionnaire(store, questionnaire.id, questionnaire.maxScore)], gap: 8),
          ]),
        ),
        AppCard(
          child: Gaps(12, [
            Heading(t('safetyPlan.title'), hint: t(store.plan == null ? 'safetyPlan.missing' : 'safetyPlan.ready')),
            Align(
              alignment: Alignment.centerLeft,
              child: Btn(
                t(store.plan == null ? 'safetyPlan.write' : 'safetyPlan.open'),
                look: Look.outline,
                tone: Tone.neutral,
                onPressed: () => context.push('/mind/safety-plan'),
              ),
            ),
          ]),
        ),
        const HelpButton(),
      ],
    );
  }

  Widget _questionnaire(MindStore store, QuestionnaireId id, int maxScore) {
    final last = store.responses[id]!.lastOrNull;
    final due = ref.read(contentProvider).questionnaire(id).isDue(last?.date, store.currentDate);
    return LinkRow(
      title: t('questionnaires.names.${id.wire}'),
      subtitle: last == null
          ? t('questionnaires.never')
          : t('questionnaires.last', {'date': weekdayDayMonthShort(last.date), 'score': last.score, 'max': maxScore}),
      trailing: due && store.loaded ? Pill(t('questionnaires.due'), tone: Tone.primary) : null,
      onTap: () => context.push('/mind/questionnaires/${id.wire}'),
    );
  }
}

/// The way to the help lines, named in words, at the end of screens that may be opened in a hard moment.
class HelpButton extends StatelessWidget {
  const HelpButton({super.key});

  @override
  Widget build(BuildContext context) => Align(
    alignment: Alignment.centerLeft,
    child: Btn(t('nav.help'), icon: LucideIcons.lifeBuoy, look: Look.outline, tone: Tone.neutral, onPressed: () => context.push('/help')),
  );
}
