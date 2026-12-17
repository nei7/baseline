import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/schema.g.dart';
import '../../app/providers.dart';
import '../../app/reloading.dart';
import '../../app/theme.dart';
import '../../domain/ids.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/more.dart';
import '../../widgets/overlays.dart';
import 'program_form.dart';
import 'training_store.dart';

/// The person's plans, and ready-made ones to start from.
class ProgramsPage extends ConsumerStatefulWidget {
  const ProgramsPage({super.key});

  @override
  ConsumerState<ProgramsPage> createState() => _ProgramsPageState();
}

class _ProgramsPageState extends ConsumerState<ProgramsPage> with Reloading {
  @override
  Future<void> load() => ref.read(trainingProvider).load();

  @override
  Widget build(BuildContext context) {
    final store = ref.watch(trainingProvider);
    final programs = store.pack?.programs ?? const <Program>[];
    return PageBody(
      title: t('training.programs.title'),
      description: t('training.programs.lead'),
      onRefresh: load,
      children: [
        Align(
          alignment: Alignment.centerLeft,
          child: Btn(
            t('training.programs.empty'),
            icon: LucideIcons.plus,
            look: Look.outline,
            tone: Tone.neutral,
            onPressed: () => context.push('/training/programs/new'),
          ),
        ),
        if (store.errorKey case final problem?) Waiting(errorKey: problem, onRetry: load),
        if (programs.isNotEmpty)
          AppCard(
            child: Gaps(8, [
              Heading(t('training.programs.yours')),
              Rows([
                for (final program in programs)
                  LinkRow(
                    key: ValueKey(program.id),
                    title: program.name,
                    subtitle: program.days.map((day) => day.name).join(' · '),
                    trailing: program.active ? Pill(t('training.programs.active'), tone: Tone.primary) : null,
                    onTap: () => context.push('/training/programs/${program.id}'),
                  ),
              ], gap: 8),
            ]),
          ),
        Heading(t('training.programs.ready'), hint: t('training.programs.readyLead')),
        for (final template in ref.watch(contentProvider).programs)
          AppCard(
            child: Gaps(8, [
              Heading(template.name, hint: template.summary),
              Text(template.days.map((day) => day.name).join(' · '), style: context.smallMuted),
              Align(
                alignment: Alignment.centerLeft,
                child: Btn(
                  t('training.programs.use'),
                  semanticLabel: t('training.programs.useNamed', {'name': template.name}),
                  icon: LucideIcons.plus,
                  look: Look.soft,
                  onPressed: () => context.push('/training/programs/new?template=${template.key}'),
                ),
              ),
            ]),
          ),
      ],
    );
  }
}

class NewProgramPage extends ConsumerStatefulWidget {
  const NewProgramPage({super.key, this.templateKey});
  final String? templateKey;

  @override
  ConsumerState<NewProgramPage> createState() => _NewProgramPageState();
}

class _NewProgramPageState extends ConsumerState<NewProgramPage> with Reloading {
  // Chosen once for this form, so sending it twice (a double tap, a retry) still makes one plan.
  final _id = newId();

  /// A ready-made plan is filled in from the exercise list, so the form waits for it.
  @override
  Future<void> load() async {
    final store = ref.read(trainingProvider);
    await store.restore();
    if (store.exercises.isEmpty) await store.load();
  }

  Future<void> _create(ProgramInput program) async {
    try {
      await ref.read(trainingProvider).saveProgram(_id, program);
      toast(t('training.programs.created'), icon: LucideIcons.check);
      if (mounted) context.go('/training');
    } on Object catch (error) {
      toastProblem(error);
    }
  }

  @override
  Widget build(BuildContext context) {
    final store = ref.watch(trainingProvider);
    final template = ref.watch(contentProvider).programs.where((template) => template.key == widget.templateKey).firstOrNull;
    return PageBody(
      title: t('training.programs.newTitle'),
      description: t(template == null ? 'training.programs.newLead' : 'training.programs.newFromTemplate'),
      children: [
        if (store.exercises.isEmpty)
          Waiting(errorKey: store.errorKey, onRetry: load)
        else
          ProgramForm(template: template, submitLabel: t('training.programs.create'), onSubmit: _create),
      ],
    );
  }
}

class ProgramPage extends ConsumerStatefulWidget {
  const ProgramPage(this.id, {super.key});
  final String id;

  @override
  ConsumerState<ProgramPage> createState() => _ProgramPageState();
}

class _ProgramPageState extends ConsumerState<ProgramPage> {
  bool _loaded = false;

  @override
  void initState() {
    super.initState();
    // Once, not on every return to the app: a plan half changed here must not be swapped for the saved one.
    Future.microtask(() async {
      await ref.read(trainingProvider).load();
      if (mounted) setState(() => _loaded = true);
    });
  }

  Future<void> _save(ProgramInput program) async {
    try {
      await ref.read(trainingProvider).saveProgram(widget.id, program);
      toast(t('training.programs.saved'), icon: LucideIcons.check);
      if (mounted) context.pop();
    } on Object catch (error) {
      toastProblem(error);
    }
  }

  Future<void> _delete(Program program) async {
    final sure = await confirm(
      context,
      title: t('training.programs.deleteTitle', {'name': program.name}),
      body: t('training.programs.deleteBody'),
      yes: t('training.programs.delete'),
    );
    if (!sure) return;
    try {
      await ref.read(trainingProvider).removeProgram(program.id);
      if (mounted) context.pop();
    } on Object catch (error) {
      toastProblem(error);
    }
  }

  @override
  Widget build(BuildContext context) {
    final store = ref.watch(trainingProvider);
    final program = store.pack?.programs.where((program) => program.id == widget.id).firstOrNull;
    if (!_loaded) return const PageBody(children: [Waiting()]);
    if (program == null) return PageBody(children: [Notice(t(store.errorKey ?? 'training.programs.notFound'))]);
    return PageBody(
      title: program.name,
      description: t('training.programs.editLead'),
      actions: [
        MoreMenu([(label: t('training.programs.delete'), icon: LucideIcons.trash2, onTap: () => _delete(program))], label: t('common.more')),
      ],
      children: [ProgramForm(key: ValueKey(program.id), program: program, submitLabel: t('common.save'), onSubmit: _save)],
    );
  }
}
