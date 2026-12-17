import 'package:flutter/widgets.dart';

import '../i18n/texts.dart';
import '../widgets/overlays.dart';

final Set<Object> _unsaved = {};

/// A form with something in it that took time to write. Leaving it, with the back gesture or by
/// another tab, asks first: on a phone both are easy to do by accident.
mixin Unsaved<W extends StatefulWidget> on State<W> {
  void touched() => _unsaved.add(this);
  void settled() => _unsaved.remove(this);

  /// Sends the form with [save], which resolves to whether it worked and may leave the screen.
  Future<void> leaveWith(Future<bool> Function() save) async {
    settled();
    if (!await save() && mounted) touched();
  }

  @override
  void dispose() {
    settled();
    super.dispose();
  }
}

/// Whether the screen can go. For `onExit` of the routes with such a form.
Future<bool> mayLeave(BuildContext context) async {
  if (_unsaved.isEmpty) return true;
  final sure = await confirm(context, title: t('unsaved.title'), body: t('unsaved.body'), yes: t('unsaved.leave'));
  if (sure) _unsaved.clear();
  return sure;
}

/// What was typed is not wanted any more: the thing it belonged to was removed.
void forgetUnsaved() => _unsaved.clear();
