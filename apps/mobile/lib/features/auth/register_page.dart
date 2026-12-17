import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/api_client.dart';
import '../../api/problem.dart';
import '../../app/providers.dart';
import '../../app/shell.dart';
import '../../app/theme.dart';
import '../../domain/content.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/inputs.dart';
import 'login_page.dart';

/// A new account. The link from the invitation says both where the server is and who may come in.
class RegisterPage extends ConsumerStatefulWidget {
  const RegisterPage({super.key});

  @override
  ConsumerState<RegisterPage> createState() => _RegisterPageState();
}

enum _Phase { link, ready, invalid }

class _RegisterPageState extends ConsumerState<RegisterPage> {
  _Phase _phase = _Phase.link;
  String _link = '';
  String _token = '';
  bool _lockedEmail = false;
  String _name = '';
  String _email = '';
  String _password = '';
  bool _pending = false;
  String? _error;

  Future<void> _attempt(Future<void> Function() action) async {
    setState(() {
      _pending = true;
      _error = null;
    });
    try {
      await action();
    } on Object catch (error) {
      if (mounted) setState(() => _error = problemMessageKey(error));
    } finally {
      if (mounted) setState(() => _pending = false);
    }
  }

  Future<void> _check() async {
    final invite = inviteFromLink(_link);
    final problem = invite == null ? 'invite.invalid' : serverProblem(invite.server);
    if (problem != null) return setState(() => _error = problem);
    await _attempt(() async {
      final api = ref.read(apiProvider)..server = invite!.server;
      final check = await api.checkInvite(token: invite.token);
      if (!mounted) return;
      setState(() {
        _token = invite.token;
        _lockedEmail = check.email != null;
        _email = check.email ?? _email;
        _phase = check.valid ? _Phase.ready : _Phase.invalid;
      });
    });
  }

  Future<void> _submit() async {
    if (_name.trim().isEmpty || !_email.contains('@')) return setState(() => _error = 'errors.validation_error');
    if (_password.length < passwordMinLength) return setState(() => _error = 'auth.register.passwordTooShort');
    await _attempt(() => ref.read(sessionProvider).signUp(name: _name.trim(), email: _email.trim(), password: _password, inviteToken: _token));
  }

  @override
  Widget build(BuildContext context) {
    Widget head(String title, String lead) => Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Semantics(header: true, child: Text(title, style: context.strong.copyWith(fontSize: 20))),
        Text(lead, style: context.smallMuted),
      ],
    );
    final problem = _error == null ? null : Notice(t(_error!, {'min': passwordMinLength}), icon: LucideIcons.circleAlert, tone: Tone.error);
    return Doorway(
      child: AutofillGroup(
        child: AppCard(
          child: Gaps(16, [
            ...switch (_phase) {
              _Phase.link => [
                head(t('auth.register.title'), t('auth.register.missingBody')),
                Field(
                  t('invite.label'),
                  help: t('invite.hint'),
                  child: TextBox(
                    value: _link,
                    onChanged: (value) => _link = value,
                    keyboard: TextInputType.url,
                    action: TextInputAction.done,
                    onSubmitted: (_) => _check(),
                  ),
                ),
                ?problem,
                Btn(t('invite.check'), onPressed: _check, loading: _pending, block: true),
              ],
              _Phase.ready => [
                head(t('auth.register.title'), t('auth.register.subtitle')),
                Field(
                  t('auth.register.name'),
                  help: t('auth.register.nameHint'),
                  child: TextBox(
                    value: _name,
                    onChanged: (value) => _name = value,
                    maxLength: 60,
                    capitalise: TextCapitalization.words,
                    autofill: const [AutofillHints.givenName],
                    action: TextInputAction.next,
                  ),
                ),
                Field(
                  t('auth.register.email'),
                  help: _lockedEmail ? t('auth.register.emailLocked') : null,
                  child: TextBox(
                    value: _email,
                    onChanged: (value) => _email = value,
                    readOnly: _lockedEmail,
                    keyboard: TextInputType.emailAddress,
                    autofill: const [AutofillHints.newUsername],
                    action: TextInputAction.next,
                  ),
                ),
                Field(
                  t('auth.register.password'),
                  help: t('auth.register.passwordHint', {'min': passwordMinLength}),
                  child: TextBox(
                    value: _password,
                    onChanged: (value) => _password = value,
                    secret: true,
                    autofill: const [AutofillHints.newPassword],
                    onSubmitted: (_) => _submit(),
                  ),
                ),
                ?problem,
                Btn(t('auth.register.submit'), onPressed: _submit, loading: _pending, block: true),
              ],
              _Phase.invalid => [
                head(t('auth.register.invalidTitle'), t('auth.register.invalidBody')),
                Btn(t('common.retry'), onPressed: () => setState(() => _phase = _Phase.link), look: Look.outline, tone: Tone.neutral),
              ],
            },
            Align(
              alignment: Alignment.centerLeft,
              child: Btn(t('auth.register.toLogin'), onPressed: () => context.go('/login'), look: Look.link, tone: Tone.neutral),
            ),
          ]),
        ),
      ),
    );
  }
}
