import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/schema.g.dart';
import '../../app/providers.dart';
import '../../app/theme.dart';
import '../../app/unsaved.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/inputs.dart';
import '../../widgets/more.dart';
import '../../widgets/overlays.dart';
import 'mind_page.dart';
import 'mind_store.dart';
import 'safety_plan_view.dart';

/// The safety plan: written in a calmer moment, read in the hardest one. It is kept on the phone
/// as well, so it opens without a connection, here and on the help screen.
class SafetyPlanPage extends ConsumerStatefulWidget {
  const SafetyPlanPage({super.key});

  @override
  ConsumerState<SafetyPlanPage> createState() => _SafetyPlanPageState();
}

class _SafetyPlanPageState extends ConsumerState<SafetyPlanPage> {
  bool _ready = false;
  bool _editing = false;

  @override
  void initState() {
    super.initState();
    Future.microtask(() async {
      final store = ref.read(mindProvider);
      // A plan already at hand is shown at once: in a hard moment nobody waits for the server.
      if (store.plan != null) setState(() => _ready = true);
      await store.loadPlan();
      if (mounted) setState(() => _ready = true);
    });
  }

  Future<bool> _save(SafetyPlanInput input) async {
    try {
      final saved = await ref.read(mindProvider).savePlan(input);
      toast(t('safetyPlan.saved'), icon: LucideIcons.check, body: saved.xpGained > 0 ? t('today.xpGained', {'xp': saved.xpGained}) : null);
      if (mounted) setState(() => _editing = false);
      return true;
    } on Object catch (error) {
      toastProblem(error);
      return false;
    }
  }

  @override
  Widget build(BuildContext context) {
    final plan = ref.watch(mindProvider).plan;
    final writing = _editing || plan == null;
    return PageBody(
      title: t('safetyPlan.title'),
      description: t('safetyPlan.lead'),
      actions: [
        if (!writing)
          Btn(
            t('safetyPlan.edit'),
            icon: LucideIcons.pencil,
            look: Look.outline,
            tone: Tone.neutral,
            small: true,
            onPressed: () => setState(() => _editing = true),
          ),
      ],
      children: [
        if (!_ready && plan == null)
          const Waiting()
        else if (writing)
          _PlanForm(plan: plan, onSubmit: _save, onCancel: plan == null ? null : () => setState(() => _editing = false))
        else
          AppCard(child: SafetyPlanView(plan)),
        const HelpButton(),
        Gaps(6, [
          Text(t('safetyPlan.about'), style: context.smallMuted),
          Sources([ref.watch(contentProvider).safetyPlanSource]),
        ]),
      ],
    );
  }
}

/// A row being typed: a line of the plan, or a person with a phone number.
class _Draft {
  _Draft([this.text = '', this.phone = '']);
  String text;
  String phone;
}

class _PlanForm extends ConsumerStatefulWidget {
  const _PlanForm({required this.plan, required this.onSubmit, required this.onCancel});
  final SafetyPlan? plan;
  final Future<bool> Function(SafetyPlanInput input) onSubmit;
  final VoidCallback? onCancel;

  @override
  ConsumerState<_PlanForm> createState() => _PlanFormState();
}

class _PlanFormState extends ConsumerState<_PlanForm> with Unsaved {
  static const _people = {'supporters', 'professionals'};

  late final Map<String, List<_Draft>> _drafts = _start(widget.plan);
  bool _saving = false;

  /// One empty row is waiting in every section, so there is always somewhere to type.
  static Map<String, List<_Draft>> _start(SafetyPlan? plan) {
    List<_Draft> lines(List<String>? lines) => [for (final line in lines ?? const <String>[]) _Draft(line), _Draft()];
    List<_Draft> people(List<SafetyPlanContact>? people) => [
      for (final person in people ?? const <SafetyPlanContact>[]) _Draft(person.name, person.phone ?? ''),
      _Draft(),
    ];
    return {
      'warningSigns': lines(plan?.warningSigns),
      'coping': lines(plan?.coping),
      'distractions': lines(plan?.distractions),
      'supporters': people(plan?.supporters),
      'professionals': people(plan?.professionals),
      'safePlace': lines(plan?.safePlace),
      'reasons': lines(plan?.reasons),
    };
  }

  Future<void> _submit() async {
    List<String> lines(String section) => [
      for (final draft in _drafts[section]!)
        if (draft.text.trim().isNotEmpty) draft.text.trim(),
    ];
    List<SafetyPlanContact> people(String section) => [
      for (final draft in _drafts[section]!)
        if (draft.text.trim().isNotEmpty) SafetyPlanContact(name: draft.text.trim(), phone: draft.phone.trim().isEmpty ? null : draft.phone.trim()),
    ];
    setState(() => _saving = true);
    await leaveWith(
      () => widget.onSubmit(
        SafetyPlanInput(
          warningSigns: lines('warningSigns'),
          coping: lines('coping'),
          distractions: lines('distractions'),
          supporters: people('supporters'),
          professionals: people('professionals'),
          safePlace: lines('safePlace'),
          reasons: lines('reasons'),
        ),
      ),
    );
    if (mounted) setState(() => _saving = false);
  }

  @override
  Widget build(BuildContext context) => Gaps(16, [
    for (final (index, section) in ref.watch(contentProvider).safetyPlanOrder.indexed) _section(index, section),
    Wrap(
      spacing: 8,
      runSpacing: 8,
      children: [
        Btn(t('safetyPlan.save'), onPressed: _submit, loading: _saving),
        if (widget.onCancel case final onCancel?) Btn(t('common.cancel'), look: Look.ghost, tone: Tone.neutral, onPressed: onCancel),
      ],
    ),
  ]);

  Widget _section(int index, String section) {
    final title = t('safetyPlan.sections.$section.title');
    final rows = _drafts[section]!;
    final people = _people.contains(section);
    return AppCard(
      child: Gaps(12, [
        Heading('${index + 1}. $title', hint: t('safetyPlan.sections.$section.hint')),
        for (final (at, draft) in rows.indexed)
          Row(
            key: ObjectKey(draft),
            spacing: 6,
            children: [
              Expanded(
                flex: 3,
                child: TextBox(
                  value: draft.text,
                  onChanged: (text) {
                    draft.text = text;
                    touched();
                  },
                  placeholder: people ? t('safetyPlan.name') : null,
                  semanticLabel: t(people ? 'safetyPlan.nameOf' : 'safetyPlan.lineOf', {'section': title, 'n': at + 1}),
                  maxLength: people ? 80 : 200,
                  maxLines: people ? 1 : 4,
                  private: true,
                ),
              ),
              if (people)
                Expanded(
                  flex: 2,
                  child: TextBox(
                    value: draft.phone,
                    onChanged: (text) {
                      draft.phone = text;
                      touched();
                    },
                    placeholder: t('safetyPlan.phone'),
                    semanticLabel: t('safetyPlan.phoneOf', {'section': title, 'n': at + 1}),
                    keyboard: TextInputType.phone,
                    maxLength: 30,
                    private: true,
                  ),
                ),
              IconBtn(
                LucideIcons.x,
                size: 18,
                label: t('safetyPlan.removeRow'),
                onPressed: () => setState(() {
                  rows.remove(draft);
                  touched();
                }),
              ),
            ],
          ),
        Align(
          alignment: Alignment.centerLeft,
          child: Btn(
            t('safetyPlan.addRow'),
            icon: LucideIcons.plus,
            look: Look.ghost,
            tone: Tone.neutral,
            small: true,
            onPressed: () => setState(() => rows.add(_Draft())),
          ),
        ),
      ]),
    );
  }
}
