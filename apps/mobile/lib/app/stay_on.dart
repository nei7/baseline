import 'package:flutter/foundation.dart';
import 'package:wakelock_plus/wakelock_plus.dart';

/// Keeps the screen lit while somebody has their hands full. A screen that goes dark is a nuisance
/// and not an error.
Future<void> stayOn({required bool on}) async {
  try {
    await WakelockPlus.toggle(enable: on);
  } on Exception catch (error) {
    debugPrint('The screen cannot be kept on: $error');
  }
}
