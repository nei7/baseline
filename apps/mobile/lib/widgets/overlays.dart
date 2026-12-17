/// Windows over a screen, and short messages.
library;

import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../api/problem.dart';
import '../app/theme.dart';
import '../i18n/texts.dart';
import 'basics.dart';

final messengerKey = GlobalKey<ScaffoldMessengerState>();

/// A short message that goes away by itself, with at most one thing to do about it.
void toast(String text, {IconData? icon, String? body, String? actionLabel, VoidCallback? onAction}) {
  final messenger = messengerKey.currentState;
  if (messenger == null) return;
  messenger
    ..clearSnackBars()
    ..showSnackBar(
      SnackBar(
        duration: Duration(seconds: onAction == null ? 4 : 7),
        persist: false,
        content: Row(
          spacing: 12,
          children: [
            if (icon != null) Icon(icon, size: 18, color: Colors.white),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(text, style: const TextStyle(fontWeight: FontWeight.w500)),
                  if (body != null) Text(body, style: const TextStyle(color: Colors.white70)),
                ],
              ),
            ),
          ],
        ),
        action: actionLabel == null || onAction == null ? null : SnackBarAction(label: actionLabel, onPressed: onAction),
      ),
    );
}

void toastProblem(Object error) => toast(t(problemMessageKey(error), {'min': 10}));

/// A window that comes from the bottom, where the thumb is.
Future<T?> showSheet<T>(BuildContext context, {required String title, String? description, required WidgetBuilder builder}) => showModalBottomSheet<T>(
  context: context,
  useRootNavigator: true,
  isScrollControlled: true,
  useSafeArea: true,
  constraints: const BoxConstraints(maxWidth: 640),
  builder: (context) => Padding(
    padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
    child: SingleChildScrollView(
      padding: EdgeInsets.fromLTRB(16, 8, 16, 16 + MediaQuery.viewPaddingOf(context).bottom),
      child: Gaps(16, [
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(
              child: Padding(
                padding: const EdgeInsets.only(top: 10),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Semantics(header: true, namesRoute: true, child: Text(title, style: context.strong.copyWith(fontSize: 18))),
                    if (description != null)
                      Padding(
                        padding: const EdgeInsets.only(top: 4),
                        child: Text(description, style: context.smallMuted),
                      ),
                  ],
                ),
              ),
            ),
            IconBtn(LucideIcons.x, label: t('common.close'), onPressed: () => Navigator.pop(context)),
          ],
        ),
        Builder(builder: builder),
      ]),
    ),
  ),
);

/// Asks before something that cannot be taken back.
Future<bool> confirm(BuildContext context, {required String title, String? body, required String yes, Tone tone = Tone.error}) async =>
    await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(title, style: context.strong.copyWith(fontSize: 18)),
        content: body == null ? null : Text(body, style: context.small),
        actions: [
          Btn(t('common.cancel'), onPressed: () => Navigator.pop(context, false), look: Look.ghost, tone: Tone.neutral),
          Btn(yes, onPressed: () => Navigator.pop(context, true), tone: tone),
        ],
      ),
    ) ??
    false;
