import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/schema.g.dart';
import '../../app/providers.dart';
import '../../app/theme.dart';
import '../../domain/content.dart';
import '../../i18n/day_names.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/line_chart.dart';
import '../../widgets/more.dart';
import '../../widgets/overlays.dart';
import '../help/crisis_lines.dart';
import 'mind_store.dart';

/// What to make of a score, in the words of the authors' manual. Never a diagnosis.
String _guidance(int score) => score >= 15
    ? 'high'
    : score >= 10
    ? 'moderate'
    : score >= 5
    ? 'mild'
    : 'minimal';

/// One questionnaire: filling it in, what the score means and does not mean, and how it changed
/// over time. The questions keep their official wording. When the answers mention thoughts of
/// death or self-harm, the help lines are shown, whatever the score and without any AI involved.
class QuestionnairePage extends ConsumerStatefulWidget {
  const QuestionnairePage(this.id, {super.key});
  final String id;

  @override
  ConsumerState<QuestionnairePage> createState() => _QuestionnairePageState();
}

class _QuestionnairePageState extends ConsumerState<QuestionnairePage> {
  final _scroll = ScrollController();
  late final Questionnaire? _questionnaire = ref.read(contentProvider).questionnaires.values.where((item) => item.id.wire == widget.id).firstOrNull;
  late List<int?> _answers = [for (final _ in _questionnaire?.items ?? const <String>[]) null];
  int? _difficulty;
  bool _ready = false;
  bool _filling = false;
  bool _saving = false;

  /// The server did not get the answers, and they speak of self-harm. The help does not wait for a connection.
  bool _helpAnyway = false;
  final _help = GlobalKey();

  List<QuestionnaireResponse> get _history => _questionnaire == null ? const [] : ref.read(mindProvider).responses[_questionnaire.id]!;

  @override
  void initState() {
    super.initState();
    Future.microtask(_open);
  }

  @override
  void dispose() {
    _scroll.dispose();
    super.dispose();
  }

  Future<void> _open() async {
    final store = ref.read(mindProvider);
    if (!store.loaded) await store.load();
    if (!mounted) return;
    setState(() => _ready = true);
    if (store.loaded && _history.isEmpty) _fill();
  }

  void _fill() {
    final store = ref.read(mindProvider);
    final todays = _history.where((response) => response.date == store.currentDate).firstOrNull;
    // Today's answers can be corrected; an earlier day starts from nothing.
    setState(() {
      _answers = [for (var index = 0; index < _answers.length; index++) todays?.answers.elementAtOrNull(index)];
      _difficulty = todays?.difficulty;
      _filling = true;
    });
  }

  Future<void> _submit(Questionnaire questionnaire) async {
    setState(() => _saving = true);
    try {
      // The points for answering are recorded, but nothing celebrates here: the result may be a
      // hard one to read, and a cheerful "+10 XP" above it would be out of place.
      await ref.read(mindProvider).saveResponse(questionnaire.id, QuestionnaireResponseInput(answers: [..._answers.nonNulls], difficulty: _difficulty));
      if (!mounted) return;
      setState(() {
        _filling = false;
        _helpAnyway = false;
      });
      if (_scroll.hasClients) _scroll.jumpTo(0);
    } on Object catch (error) {
      toastProblem(error);
      final item = questionnaire.selfHarmItem;
      if (mounted && item != null && (_answers[item] ?? 0) > 0) {
        setState(() => _helpAnyway = true);
        // It comes below the button that was just pressed, where nobody would look for it.
        WidgetsBinding.instance.addPostFrameCallback((_) {
          final place = _help.currentContext;
          if (place != null) unawaited(Scrollable.ensureVisible(place, duration: const Duration(milliseconds: 300)));
        });
      }
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Future<void> _remove(QuestionnaireResponse response) async {
    try {
      await ref.read(mindProvider).removeResponse(response.questionnaire, response.date);
    } on Object catch (error) {
      toastProblem(error);
    }
  }

  @override
  Widget build(BuildContext context) {
    final store = ref.watch(mindProvider);
    final questionnaire = _questionnaire;
    if (questionnaire == null) return PageBody(children: [Notice(t('questionnaires.notFound'))]);
    final history = store.responses[questionnaire.id]!;
    final latest = history.lastOrNull;
    return PageBody(
      controller: _scroll,
      title: t('questionnaires.names.${questionnaire.id.wire}'),
      description: t('questionnaires.what', {'n': questionnaire.items.length}),
      children: [
        if (!_ready || (!store.loaded && latest == null && !_filling))
          Waiting(errorKey: _ready ? store.errorKey : null, onRetry: _open)
        else ...[
          if (latest != null && !_filling) ...[
            _result(questionnaire, latest, due: questionnaire.isDue(latest.date, store.currentDate), today: latest.date == store.currentDate),
            if (latest.selfHarm) const _HelpNow(),
          ],
          if (_filling) _form(questionnaire, cancellable: latest != null),
          if (_filling && _helpAnyway) _HelpNow(key: _help),
          if (history.isNotEmpty && !_filling) _past(history),
        ],
        Gaps(8, [Text(t('questionnaires.wording'), style: context.smallMuted), Sources(questionnaire.sources)]),
      ],
    );
  }

  Widget _result(Questionnaire questionnaire, QuestionnaireResponse latest, {required bool due, required bool today}) => AppCard(
    child: Gaps(10, [
      Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(t('questionnaires.resultOf', {'date': dayMonthYear(latest.date)}), style: context.smallMuted),
          Text.rich(
            TextSpan(
              text: '${latest.score}',
              style: context.title.copyWith(fontSize: 44, height: 1.2, fontFeatures: tabular),
              children: [
                TextSpan(
                  text: ' ${t('questionnaires.outOf', {'max': questionnaire.maxScore})}',
                  style: context.body.copyWith(color: context.colors.muted),
                ),
              ],
            ),
          ),
        ],
      ),
      Text(t('questionnaires.severityLine', {'severity': t('questionnaires.severity.${latest.severity.wire}')}), style: context.strong),
      Text(t('questionnaires.guidance.${_guidance(latest.score)}'), style: context.body),
      Text(t('questionnaires.notDiagnosis'), style: context.smallMuted),
      Align(
        alignment: Alignment.centerLeft,
        child: Btn(
          t(today ? 'questionnaires.correct' : 'questionnaires.fill'),
          look: due ? Look.solid : Look.outline,
          tone: due ? Tone.primary : Tone.neutral,
          onPressed: _fill,
        ),
      ),
      if (!due) Text(t('questionnaires.notDueYet', {'days': questionnaire.intervalDays}), style: context.smallMuted),
    ]),
  );

  Widget _form(Questionnaire questionnaire, {required bool cancellable}) {
    final answered = _answers.nonNulls.length;
    final frequency = ref.read(contentProvider).frequencyAnswers;
    return Gaps(24, [
      Text(questionnaire.lead, style: context.strong),
      for (final (index, item) in questionnaire.items.indexed)
        _Question(
          '${index + 1}. $item',
          answers: frequency,
          value: _answers[index],
          onChanged: (value) => setState(() => _answers = [for (final (at, answer) in _answers.indexed) at == index ? value : answer]),
        ),
      if (questionnaire.difficultyQuestion case final question?) ...[
        const Divider(),
        _Question(
          question,
          answers: questionnaire.difficultyAnswers,
          value: _difficulty,
          onChanged: (value) => setState(() => _difficulty = _difficulty == value ? null : value),
        ),
      ],
      Wrap(
        spacing: 12,
        runSpacing: 8,
        crossAxisAlignment: WrapCrossAlignment.center,
        children: [
          Btn(t('questionnaires.submit'), loading: _saving, onPressed: answered == _answers.length ? () => _submit(questionnaire) : null),
          Text(t('questionnaires.answered', {'done': answered, 'all': _answers.length}), style: context.smallMuted),
          if (cancellable) Btn(t('common.cancel'), look: Look.ghost, tone: Tone.neutral, onPressed: () => setState(() => _filling = false)),
        ],
      ),
    ]);
  }

  Widget _past(List<QuestionnaireResponse> history) => AppCard(
    child: Gaps(12, [
      Heading(t('questionnaires.history')),
      if (history.length >= 2)
        LineChart(
          [
            ChartSeries(
              label: t('questionnaires.score'),
              color: context.colors.mind,
              points: [for (final response in history) (date: response.date, value: response.score.toDouble())],
            ),
          ],
          label: t('questionnaires.history'),
          unit: t('questionnaires.points'),
          digits: 0,
        ),
      Rows([
        for (final response in history.reversed)
          Row(
            key: ValueKey(response.date),
            spacing: 8,
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(dayMonthYear(response.date), style: context.small),
                    Text(t('questionnaires.severity.${response.severity.wire}'), style: context.smallMuted),
                  ],
                ),
              ),
              Text('${response.score}', style: context.strong.copyWith(fontFeatures: tabular)),
              IconBtn(LucideIcons.x, size: 18, label: t('questionnaires.remove', {'date': dayMonthYear(response.date)}), onPressed: () => _remove(response)),
            ],
          ),
      ], gap: 4),
    ]),
  );
}

/// One question with its answers, one under another: their words are too long to stand in a row.
class _Question extends StatelessWidget {
  const _Question(this.question, {required this.answers, required this.value, required this.onChanged});
  final String question;
  final List<String> answers;
  final int? value;
  final ValueChanged<int> onChanged;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Semantics(
      container: true,
      explicitChildNodes: true,
      child: Gaps(6, [
        Text(question, style: context.body),
        for (final (index, answer) in answers.indexed)
          Semantics(
            container: true,
            inMutuallyExclusiveGroup: true,
            checked: value == index,
            child: Material(
              color: value == index ? c.primary : Colors.transparent,
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(8),
                side: BorderSide(color: value == index ? c.primary : c.border),
              ),
              clipBehavior: Clip.antiAlias,
              child: InkWell(
                onTap: () => onChanged(index),
                child: ConstrainedBox(
                  constraints: const BoxConstraints(minHeight: 44),
                  child: Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                    child: Align(
                      alignment: Alignment.centerLeft,
                      heightFactor: 1,
                      child: Text(answer, style: context.small.copyWith(color: value == index ? c.onPrimary : c.text)),
                    ),
                  ),
                ),
              ),
            ),
          ),
      ]),
    );
  }
}

class _HelpNow extends StatelessWidget {
  const _HelpNow({super.key});

  @override
  Widget build(BuildContext context) => Gaps(16, [
    Heading(t('questionnaires.selfHarmTitle')),
    Text(t('questionnaires.selfHarmBody'), style: context.body),
    const CrisisLines(),
    Align(
      alignment: Alignment.centerLeft,
      child: Btn(t('safetyPlan.title'), icon: LucideIcons.shield, look: Look.outline, tone: Tone.neutral, onPressed: () => context.push('/mind/safety-plan')),
    ),
  ]);
}
