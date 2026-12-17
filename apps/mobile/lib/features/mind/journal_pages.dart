import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/problem.dart';
import '../../api/schema.g.dart';
import '../../app/providers.dart';
import '../../app/theme.dart';
import '../../app/unsaved.dart';
import '../../domain/dates.dart';
import '../../domain/ids.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/inputs.dart';
import '../../widgets/overlays.dart';
import 'mind_store.dart';

JournalKind _kindOf(String? wire) => JournalKind.values.where((kind) => kind.wire == wire).firstOrNull ?? JournalKind.free;

class NewJournalEntryPage extends ConsumerStatefulWidget {
  const NewJournalEntryPage({super.key, this.kind});
  final String? kind;

  @override
  ConsumerState<NewJournalEntryPage> createState() => _NewJournalEntryPageState();
}

class _NewJournalEntryPageState extends ConsumerState<NewJournalEntryPage> {
  // Chosen once for this form, so sending it twice (a double tap, a retry) still makes one entry.
  final _id = newId();

  @override
  Widget build(BuildContext context) {
    final kind = _kindOf(widget.kind);
    return PageBody(
      title: ref.watch(contentProvider).journal[kind]?.name ?? t('journal.title'),
      children: [
        JournalForm(kind: kind, date: ref.read(mindProvider).currentDate, submitLabel: t('journal.save'), onSubmit: (input) => _save(context, ref, _id, input)),
      ],
    );
  }
}

/// Keeps the entry and leaves the screen. False when it could not even be stored on the phone.
Future<bool> _save(BuildContext context, WidgetRef ref, String id, JournalEntryInput input) async {
  final sent = await ref.read(mindProvider).saveEntry(id, input);
  if (sent == null) return false;
  toast(t(sent ? 'journal.saved' : 'journal.savedOffline'), icon: LucideIcons.check);
  if (context.mounted) context.pop();
  return true;
}

class JournalEntryPage extends ConsumerStatefulWidget {
  const JournalEntryPage(this.id, {super.key});
  final String id;

  @override
  ConsumerState<JournalEntryPage> createState() => _JournalEntryPageState();
}

class _JournalEntryPageState extends ConsumerState<JournalEntryPage> {
  JournalEntry? _entry;
  String? _errorKey;

  @override
  void initState() {
    super.initState();
    scheduleMicrotask(_open);
  }

  Future<void> _open() async {
    setState(() => _errorKey = null);
    try {
      final entry = await ref.read(mindProvider).fetchEntry(widget.id);
      if (mounted) setState(() => _entry = entry);
    } on Object catch (error) {
      if (mounted) setState(() => _errorKey = problemMessageKey(error));
    }
  }

  Future<void> _delete() async {
    if (!await confirm(context, title: t('journal.deleteTitle'), body: t('journal.deleteBody'), yes: t('journal.delete'))) return;
    unawaited(ref.read(mindProvider).removeEntry(widget.id));
    forgetUnsaved();
    if (mounted) context.pop();
  }

  @override
  Widget build(BuildContext context) {
    final entry = _entry;
    if (entry == null) {
      return PageBody(
        children: [Waiting(errorKey: _errorKey, onRetry: _open)],
      );
    }
    return PageBody(
      title: ref.watch(contentProvider).journal[entry.kind]?.name ?? t('journal.title'),
      actions: [IconBtn(LucideIcons.trash2, label: t('journal.delete'), onPressed: _delete)],
      children: [
        JournalForm(entry: entry, kind: entry.kind, date: entry.date, submitLabel: t('common.save'), onSubmit: (input) => _save(context, ref, entry.id, input)),
      ],
    );
  }
}

/// A journal entry, for writing and for changing: the questions of its kind, and free text. Any
/// of it may be left empty, as long as something is written.
class JournalForm extends ConsumerStatefulWidget {
  const JournalForm({super.key, this.entry, required this.kind, required this.date, required this.submitLabel, required this.onSubmit});
  final JournalEntry? entry;
  final JournalKind kind;
  final LocalDate date;
  final String submitLabel;

  /// Resolves to whether the entry is safe.
  final Future<bool> Function(JournalEntryInput input) onSubmit;

  @override
  ConsumerState<JournalForm> createState() => _JournalFormState();
}

class _JournalFormState extends ConsumerState<JournalForm> with Unsaved {
  late LocalDate _date = widget.date;
  late String _title = widget.entry?.title ?? '';
  late String _body = widget.entry?.body ?? '';
  late final Map<String, String> _answers = {...?widget.entry?.answers};
  bool _empty = false;
  bool _saving = false;

  Future<void> _submit() async {
    final answers = {
      for (final MapEntry(:key, value: text) in _answers.entries)
        if (text.trim().isNotEmpty) key: text.trim(),
    };
    setState(() => _empty = _body.trim().isEmpty && answers.isEmpty);
    if (_empty) return;
    final title = _title.trim();
    setState(() => _saving = true);
    await leaveWith(
      () => widget.onSubmit(JournalEntryInput(date: _date, kind: widget.kind, title: title.isEmpty ? null : title, body: _body.trim(), answers: answers)),
    );
    if (mounted) setState(() => _saving = false);
  }

  @override
  Widget build(BuildContext context) {
    final template = ref.watch(contentProvider).journal[widget.kind];
    final prompts = template?.prompts ?? const [];
    Widget writing(String value, ValueChanged<String> onChanged, {required int lines, required int most}) => TextBox(
      value: value,
      onChanged: (text) {
        onChanged(text);
        touched();
      },
      lines: lines,
      maxLines: 400,
      maxLength: most,
      private: true,
    );
    return Gaps(20, [
      if (template != null) Text(template.lead, style: context.smallMuted),
      for (final prompt in prompts)
        Field(prompt.label, help: prompt.help, child: writing(_answers[prompt.key] ?? '', (text) => _answers[prompt.key] = text, lines: 2, most: 5000)),
      Field(
        t(prompts.isEmpty ? 'journal.form.body' : 'journal.form.more'),
        child: writing(_body, (text) => _body = text, lines: prompts.isEmpty ? 10 : 3, most: 20000),
      ),
      Field(
        t('journal.form.title'),
        hint: t('common.optional'),
        child: TextBox(
          value: _title,
          onChanged: (text) {
            _title = text;
            touched();
          },
          maxLength: 120,
          private: true,
        ),
      ),
      Field(
        t('journal.form.date'),
        child: DateBox(
          value: _date,
          last: ref.read(mindProvider).currentDate,
          label: t('journal.form.date'),
          onChanged: (date) => setState(() => _date = date ?? _date),
        ),
      ),
      if (_empty) Notice(t('journal.form.empty'), icon: LucideIcons.circleAlert, tone: Tone.warning),
      Btn(widget.submitLabel, onPressed: _submit, loading: _saving, block: true),
    ]);
  }
}
