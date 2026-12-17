import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/problem.dart';
import '../../api/schema.g.dart';
import '../../app/providers.dart';
import '../../app/shell.dart';
import '../../app/theme.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/overlays.dart';
import '../settings/profile_form.dart';

class OnboardingPage extends ConsumerStatefulWidget {
  const OnboardingPage({super.key});

  @override
  ConsumerState<OnboardingPage> createState() => _OnboardingPageState();
}

class _OnboardingPageState extends ConsumerState<OnboardingPage> {
  bool _pending = false;
  String? _error;

  Future<void> _save(Profile profile) async {
    setState(() {
      _pending = true;
      _error = null;
    });
    try {
      await ref.read(sessionProvider).saveProfile(profile);
      toast(t('onboarding.done'), icon: LucideIcons.sparkles);
    } on Object catch (error) {
      if (mounted) setState(() => _error = problemMessageKey(error));
    } finally {
      if (mounted) setState(() => _pending = false);
    }
  }

  @override
  Widget build(BuildContext context) => Doorway(
    child: AppCard(
      child: Gaps(20, [
        Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Semantics(header: true, child: Text(t('onboarding.title'), style: context.strong.copyWith(fontSize: 20))),
            Text(t('onboarding.subtitle'), style: context.smallMuted),
          ],
        ),
        if (_error != null) Notice(t(_error!), icon: LucideIcons.circleAlert, tone: Tone.error),
        ProfileForm(suggestedName: ref.watch(sessionProvider).me?.user.name, submitLabel: t('onboarding.submit'), loading: _pending, onSubmit: _save),
      ]),
    ),
  );
}
