import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/problem.dart';
import '../../api/schema.g.dart';
import '../../app/providers.dart';
import '../../app/reloading.dart';
import '../../app/theme.dart';
import '../../domain/dates.dart';
import '../../domain/ids.dart';
import '../../i18n/day_names.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/inputs.dart';
import '../../widgets/overlays.dart';

final _invitesProvider = FutureProvider.autoDispose<List<Invite>>((ref) async {
  ref.watch(userIdProvider);
  return (await ref.watch(apiProvider).listInvites()).items;
});

/// Invitations: the only way a new account can be created.
class InvitesCard extends ConsumerWidget {
  const InvitesCard({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final timeZone = ref.watch(sessionProvider).timeZone;
    String day(String instant) => dayMonthYear(localDateAt(DateTime.parse(instant), timeZone));
    String when(Invite invite) => switch (invite.state) {
      InviteState.used when invite.usedAt != null => t('invites.used', {'date': day(invite.usedAt!)}),
      InviteState.expired => t('invites.expired', {'date': day(invite.expiresAt)}),
      _ => t('invites.expires', {'date': day(invite.expiresAt)}),
    };

    Future<void> revoke(Invite invite) async {
      try {
        await ref.read(apiProvider).revokeInvite(id: invite.id);
        toast(t('invites.revoked'), icon: LucideIcons.check);
      } on Object catch (error) {
        toastProblem(error);
      }
      if (ref.context.mounted) ref.invalidate(_invitesProvider);
    }

    return AppCard(
      child: Gaps(16, [
        Heading(t('invites.title'), hint: t('invites.hint')),
        Answer(
          ref.watch(_invitesProvider),
          onRetry: () => ref.invalidate(_invitesProvider),
          builder: (invites) => invites.isEmpty
              ? Text(t('invites.empty'), style: context.smallMuted)
              : Rows([
                  for (final invite in invites)
                    Row(
                      spacing: 8,
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Wrap(
                                spacing: 8,
                                children: [
                                  Text(invite.note ?? invite.email ?? t('invites.anyone'), style: context.small),
                                  Pill(t('invites.state.${invite.state.wire}'), tone: invite.state == InviteState.open ? Tone.primary : Tone.neutral),
                                ],
                              ),
                              Text([if (invite.note != null) ?invite.email, when(invite)].join(' · '), style: context.smallMuted),
                            ],
                          ),
                        ),
                        if (invite.state != InviteState.used) IconBtn(LucideIcons.trash2, label: t('invites.revoke'), onPressed: () => revoke(invite)),
                      ],
                    ),
                ]),
        ),
        Align(
          alignment: Alignment.centerLeft,
          child: Btn(
            t('invites.create'),
            icon: LucideIcons.plus,
            look: Look.soft,
            onPressed: () async {
              await showSheet<void>(context, title: t('invites.createTitle'), description: t('invites.hint'), builder: (_) => const _InviteForm());
              if (ref.context.mounted) ref.invalidate(_invitesProvider);
            },
          ),
        ),
      ]),
    );
  }
}

class _InviteForm extends ConsumerStatefulWidget {
  const _InviteForm();

  @override
  ConsumerState<_InviteForm> createState() => _InviteFormState();
}

class _InviteFormState extends ConsumerState<_InviteForm> {
  final _id = newId();
  String _email = '';
  String _note = '';
  int _days = 7;
  bool _busy = false;
  String? _error;

  /// Set after a successful creation: the one moment the link exists outside the recipient's hands.
  CreatedInvite? _created;

  Future<void> _create() async {
    final email = _email.trim();
    if (email.isNotEmpty && !email.contains('@')) return setState(() => _error = 'errors.validation_error');
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final created = await ref
          .read(apiProvider)
          .createInvite(
            body: InviteInput(id: _id, email: email.isEmpty ? null : email, note: _note.trim().isEmpty ? null : _note.trim(), validDays: _days),
          );
      if (mounted) setState(() => _created = created);
    } on Object catch (error) {
      if (mounted) setState(() => _error = problemMessageKey(error));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_created case final created?) {
      return Gaps(16, [
        Notice(t('invites.createdTitle'), body: t('invites.createdBody'), icon: LucideIcons.check, tone: Tone.primary),
        SelectableText(created.url, style: context.small.copyWith(fontFamily: 'monospace')),
        Btn(
          t('invites.copyLink'),
          icon: LucideIcons.copy,
          block: true,
          onPressed: () async {
            await Clipboard.setData(ClipboardData(text: created.url));
            if (context.mounted) Navigator.pop(context);
            toast(t('common.copied'), icon: LucideIcons.check);
          },
        ),
      ]);
    }
    return Gaps(16, [
      Field(
        t('invites.email'),
        hint: t('common.optional'),
        help: t('invites.emailHint'),
        child: TextBox(value: _email, onChanged: (value) => _email = value, keyboard: TextInputType.emailAddress),
      ),
      Field(
        t('invites.note'),
        hint: t('common.optional'),
        child: TextBox(value: _note, onChanged: (value) => _note = value, placeholder: t('invites.notePlaceholder'), maxLength: 120),
      ),
      Field(
        t('invites.validDays'),
        child: Choice(
          value: _days,
          options: {
            for (final days in [1, 3, 7, 14, 30]) days: t('invites.validDaysOption', {}, days),
          },
          onChanged: (days) => setState(() => _days = days),
        ),
      ),
      if (_error != null) Notice(t(_error!), tone: Tone.error),
      Btn(t('invites.submit'), onPressed: _create, loading: _busy, block: true),
    ]);
  }
}
