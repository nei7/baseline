import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/schema.g.dart';
import '../../app/providers.dart';
import '../../app/theme.dart';
import '../../i18n/texts.dart';
import '../../offline/local_db.dart';
import '../../widgets/basics.dart';
import '../../widgets/inputs.dart';
import '../../widgets/overlays.dart';
import '../nights/nights_card.dart';
import '../nights/strap_card.dart';
import '../reminders/now_card.dart';
import '../reminders/reminders_card.dart';
import 'account_card.dart';
import 'coding_card.dart';
import 'invites_card.dart';
import 'profile_form.dart';

/// The version in pubspec.yaml.
const appVersion = '0.7.0';

class SettingsPage extends ConsumerStatefulWidget {
  const SettingsPage({super.key});

  @override
  ConsumerState<SettingsPage> createState() => _SettingsPageState();
}

class _SettingsPageState extends ConsumerState<SettingsPage> {
  bool _saving = false;
  bool _signingOut = false;

  /// Shown when changes are still waiting to be sent: logging out would lose them.
  bool _confirming = false;

  Future<void> _saveProfile(Profile profile) async {
    setState(() => _saving = true);
    try {
      await ref.read(sessionProvider).saveProfile(profile);
      toast(t('profile.saved'), icon: LucideIcons.check);
    } on Object catch (error) {
      toastProblem(error);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Future<void> _signOut({bool force = false}) async {
    final outbox = ref.read(outboxProvider);
    setState(() => _signingOut = true);
    try {
      if (!force && outbox.pending > 0 && !await outbox.flush()) {
        setState(() => _confirming = true);
        return;
      }
      final (session, device) = (ref.read(sessionProvider), ref.read(deviceProvider));
      final userId = session.userId;
      await session.signOut();
      await leaveNothing(userId, device);
    } on Object catch (error) {
      toastProblem(error);
    } finally {
      if (mounted) setState(() => _signingOut = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final session = ref.watch(sessionProvider);
    final device = ref.watch(deviceProvider);
    return PageBody(
      title: t('settings.title'),
      children: [
        AppCard(
          child: Gaps(20, [
            Heading(t('settings.profile'), hint: t('settings.profileHint')),
            ProfileForm(initial: session.profile, submitLabel: t('common.save'), loading: _saving, onSubmit: _saveProfile),
          ]),
        ),
        AppCard(
          child: Gaps(12, [
            Heading(t('settings.appearance'), hint: t('settings.appearanceHint')),
            Segments(
              label: t('settings.theme'),
              value: device.theme,
              options: {for (final mode in ThemeMode.values) mode: t('settings.themes.${mode.name}')},
              onChanged: (mode) => unawaited(device.setTheme(mode)),
            ),
          ]),
        ),
        const NowCard(),
        const RemindersCard(),
        const StrapCard(),
        const NightsCard(),
        const CodingCard(),
        const InvitesCard(),
        AppCard(
          child: Gaps(12, [
            Heading(
              t('settings.account'),
              hint: t('settings.signedInAs', {'email': session.me?.user.email}),
              trailing: Btn(
                t('nav.signOut'),
                icon: LucideIcons.logOut,
                look: Look.outline,
                tone: Tone.neutral,
                small: true,
                loading: _signingOut,
                onPressed: _signOut,
              ),
            ),
            if (_confirming)
              Notice(
                t('settings.signOutPending'),
                icon: LucideIcons.cloudOff,
                tone: Tone.warning,
                actions: [
                  Btn(t('common.cancel'), look: Look.outline, tone: Tone.neutral, small: true, onPressed: () => setState(() => _confirming = false)),
                  Btn(t('settings.signOutAnyway'), tone: Tone.warning, small: true, onPressed: () => _signOut(force: true)),
                ],
              ),
            Text(session.api.server, style: context.smallMuted),
          ]),
        ),
        const AccountCard(),
        Text('${t('app.name')} · ${t('settings.version', {'version': appVersion})}', style: context.smallMuted, textAlign: TextAlign.center),
      ],
    );
  }
}

/// Nothing of a person stays on the phone for whoever logs in next.
Future<void> leaveNothing(String? userId, DeviceSettings device) async {
  await device.setReminders(on: false);
  await device.setNow(on: false);
  await device.setHealth(on: false);
  await device.setScreen(on: false);
  // The stores of the person go away with them; a moment for the last of them to let go of the database.
  await Future<void>.delayed(const Duration(milliseconds: 50));
  if (userId != null) await LocalDb.deleteFor(userId);
}
