import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/api_client.dart';
import '../../api/problem.dart';
import '../../app/providers.dart';
import '../../app/shell.dart';
import '../../app/theme.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/inputs.dart';

/// What is wrong with an address a person typed, as a text key; null when nothing is.
String? serverProblem(String? server) => server == null
    ? 'server.invalid'
    // A plain connection would send the password in the open. Only a build for work on the app may use one.
    : kReleaseMode && !server.startsWith('https://')
    ? 'server.needsHttps'
    : null;

class LoginPage extends ConsumerStatefulWidget {
  const LoginPage({super.key});

  @override
  ConsumerState<LoginPage> createState() => _LoginPageState();
}

class _LoginPageState extends ConsumerState<LoginPage> {
  late String _server = ref.read(apiProvider).server.replaceFirst('https://', '');
  String _email = '';
  String _password = '';
  bool _pending = false;
  String? _serverError;
  String? _error;

  Future<void> _submit() async {
    final server = serverAddress(_server);
    setState(() {
      _serverError = serverProblem(server);
      _error = !_email.contains('@') || _password.isEmpty ? 'errors.validation_error' : null;
      _pending = _serverError == null && _error == null;
    });
    if (!_pending) return;
    try {
      await ref.read(sessionProvider).signIn(server!, _email.trim(), _password);
      // The router takes it from here: somebody logged in has no business on this screen.
    } on Object catch (error) {
      if (mounted) setState(() => _error = problemMessageKey(error));
    } finally {
      if (mounted) setState(() => _pending = false);
    }
  }

  @override
  Widget build(BuildContext context) => Doorway(
    child: AutofillGroup(
      child: AppCard(
        child: Gaps(16, [
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Semantics(header: true, child: Text(t('auth.login.title'), style: context.strong.copyWith(fontSize: 20))),
              Text(t('auth.login.subtitle'), style: context.smallMuted),
            ],
          ),
          Field(
            t('server.label'),
            help: t('server.hint'),
            error: _serverError == null ? null : t(_serverError!),
            child: TextBox(
              value: _server,
              onChanged: (value) => _server = value,
              keyboard: TextInputType.url,
              placeholder: 'baseline.example.com',
              action: TextInputAction.next,
            ),
          ),
          Field(
            t('auth.login.email'),
            child: TextBox(
              value: _email,
              onChanged: (value) => _email = value,
              keyboard: TextInputType.emailAddress,
              autofill: const [AutofillHints.username],
              action: TextInputAction.next,
            ),
          ),
          Field(
            t('auth.login.password'),
            child: TextBox(
              value: _password,
              onChanged: (value) => _password = value,
              secret: true,
              autofill: const [AutofillHints.password],
              action: TextInputAction.done,
              onSubmitted: (_) => _submit(),
            ),
          ),
          if (_error != null) Notice(t(_error!), icon: LucideIcons.circleAlert, tone: Tone.error),
          Btn(t('auth.login.submit'), onPressed: _submit, loading: _pending, block: true),
          Text(t('auth.login.noAccount'), style: context.smallMuted),
          Btn(t('invite.open'), onPressed: () => context.go('/register'), look: Look.outline, tone: Tone.neutral, icon: LucideIcons.ticket, block: true),
        ]),
      ),
    ),
  );
}
