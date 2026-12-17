import 'dart:typed_data';

import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/problem.dart';
import '../../api/schema.g.dart';
import '../../app/providers.dart';
import '../../domain/content.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/inputs.dart';
import '../../widgets/overlays.dart';
import 'settings_page.dart';

/// The account: a copy of everything in it, a new password, and leaving for good.
class AccountCard extends ConsumerStatefulWidget {
  const AccountCard({super.key});

  @override
  ConsumerState<AccountCard> createState() => _AccountCardState();
}

class _AccountCardState extends ConsumerState<AccountCard> {
  bool _exporting = false;

  Future<void> _export() async {
    setState(() => _exporting = true);
    try {
      final bytes = await ref.read(apiProvider).download(ApiPath.exportAccount());
      final date = ref.read(sessionProvider).today();
      final path = await FilePicker.saveFile(fileName: 'baseline-$date.json', bytes: Uint8List.fromList(bytes));
      if (path != null) toast(t('account.exported'), icon: LucideIcons.check);
    } on Object catch (error) {
      toastProblem(error);
    } finally {
      if (mounted) setState(() => _exporting = false);
    }
  }

  Future<void> _change() async {
    final changed = await showSheet<bool>(
      context,
      title: t('account.password.change'),
      description: t('account.password.lead'),
      builder: (_) =>
          _PasswordForm(submitLabel: t('common.save'), asksForNew: true, submit: (current, next) => ref.read(sessionProvider).changePassword(current, next)),
    );
    if (changed ?? false) toast(t('account.password.changed'), icon: LucideIcons.check);
  }

  Future<void> _leave() async {
    final (session, device) = (ref.read(sessionProvider), ref.read(deviceProvider));
    final userId = session.userId;
    final gone = await showSheet<bool>(
      context,
      title: t('account.delete.title'),
      description: t('account.delete.body'),
      builder: (_) => _PasswordForm(
        submitLabel: t('account.delete.confirm'),
        tone: Tone.error,
        submit: (current, _) => session.api.deleteAccount(body: AccountDeletion(password: current)),
      ),
    );
    if (!(gone ?? false)) return;
    await session.forget();
    await leaveNothing(userId, device);
    toast(t('account.delete.done'), icon: LucideIcons.check);
  }

  @override
  Widget build(BuildContext context) => AppCard(
    child: Gaps(16, [
      Heading(t('account.title'), hint: t('account.lead')),
      Wrap(
        spacing: 8,
        runSpacing: 8,
        children: [
          Btn(t('account.export'), icon: LucideIcons.download, look: Look.outline, tone: Tone.neutral, loading: _exporting, onPressed: _export),
          Btn(t('account.password.change'), icon: LucideIcons.keyRound, look: Look.outline, tone: Tone.neutral, onPressed: _change),
          Btn(t('account.delete.open'), icon: LucideIcons.trash2, look: Look.ghost, tone: Tone.error, onPressed: _leave),
        ],
      ),
    ]),
  );
}

class _PasswordForm extends StatefulWidget {
  const _PasswordForm({required this.submitLabel, required this.submit, this.asksForNew = false, this.tone = Tone.primary});
  final String submitLabel;
  final Future<void> Function(String current, String next) submit;
  final bool asksForNew;
  final Tone tone;

  @override
  State<_PasswordForm> createState() => _PasswordFormState();
}

class _PasswordFormState extends State<_PasswordForm> {
  String _current = '';
  String _next = '';
  bool _busy = false;
  String? _problem;

  Future<void> _submit() async {
    if (widget.asksForNew && _next.length < passwordMinLength) return setState(() => _problem = 'auth.register.passwordTooShort');
    setState(() {
      _busy = true;
      _problem = null;
    });
    try {
      await widget.submit(_current, _next);
      if (mounted) Navigator.pop(context, true);
    } on Object catch (error) {
      final wrong = error is ApiProblem && error.code == 'forbidden';
      if (mounted) setState(() => _problem = wrong ? 'account.wrongPassword' : problemMessageKey(error));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => AutofillGroup(
    child: Gaps(16, [
      Field(
        t(widget.asksForNew ? 'account.password.current' : 'account.delete.password'),
        child: TextBox(value: _current, onChanged: (value) => setState(() => _current = value), secret: true, autofill: const [AutofillHints.password]),
      ),
      if (widget.asksForNew)
        Field(
          t('account.password.next'),
          help: t('auth.register.passwordHint', {'min': passwordMinLength}),
          child: TextBox(value: _next, onChanged: (value) => setState(() => _next = value), secret: true, autofill: const [AutofillHints.newPassword]),
        ),
      if (_problem != null) Notice(t(_problem!, {'min': passwordMinLength}), icon: LucideIcons.circleAlert, tone: Tone.warning),
      Btn(
        widget.submitLabel,
        tone: widget.tone,
        loading: _busy,
        block: true,
        onPressed: _current.isEmpty || (widget.asksForNew && _next.isEmpty) ? null : _submit,
      ),
    ]),
  );
}
