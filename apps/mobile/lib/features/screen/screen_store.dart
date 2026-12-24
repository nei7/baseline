import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../api/problem.dart';
import '../../app/personal_store.dart';
import '../../app/providers.dart';
import '../../app/usage.dart';
import '../nights/nights_store.dart';
import 'screen_sync.dart';

final screenProvider = personalStore(ScreenStore.new);

/// The time this phone was in use: whether it is read here, and its way to the server. Nothing of
/// it stays on the phone, not even in memory: what the server made of it is shown from its answer.
class ScreenStore extends PersonalStore {
  ScreenStore(super.ref) : _ref = ref, _usage = ref.read(usageProvider), _device = ref.read(deviceProvider);

  final Ref _ref;
  final UsageStore _usage;
  final DeviceSettings _device;

  /// Whether this phone can tell how it was used: from Android 9 on. null until it is asked.
  bool? available;

  /// Whether Android lets the app see it. The person says so on a page of the system's settings,
  /// and can take it back there at any time.
  bool allowed = false;

  /// Whether it is read here: the person wants it, and Android lets the app.
  bool get here => _device.screen && allowed;

  /// The person wants it read, and Android does not let the app any more. Nothing is read then.
  bool get refused => _device.screen && available == true && !allowed;

  /// The person was sent to the page of the system, and is back without Android letting the app in.
  /// From Android 15 on it does not let them say yes to an app that is not from a shop, until they
  /// allow that on the page about the app: nothing here can see which it was, so the way is told.
  bool get waits => _asked && available == true && !allowed;

  /// Whether Android failed to hand over what it has.
  bool unreadable = false;

  /// Why the server did not get it, when it did not.
  String? unsentKey;

  /// The person asked for it here and was sent to the page of the system. It goes on once Android
  /// allows it, which is looked up each time they come back to the app.
  bool _asked = false;

  Future<void>? _loading;

  /// Several places may ask at once; they wait for the same answer.
  Future<void> load() => _loading ??= _load().whenComplete(() => _loading = null);

  /// After something changed here: a load that began before may not have seen it.
  Future<void> loadAnew() async {
    await _loading;
    if (!isGone) await load();
  }

  Future<void> _load() async {
    final answer = await _usage.allowed();
    if (isGone) return;
    available = answer != null;
    allowed = answer ?? false;
    final begins = _asked && allowed;
    if (begins) {
      _asked = false;
      await _device.setScreen(on: true);
    }
    changed();
    Object? problem;
    try {
      problem = await sendScreen(api, _usage, session, _device);
      unreadable = false;
    } on PlatformException catch (error) {
      debugPrint('How the phone was used could not be read: $error');
      unreadable = true;
    }
    if (isGone) return;
    unsentKey = problem == null ? null : problemMessageKey(problem);
    changed();
    // Whether the phone is read every hour depends on this too.
    if (begins) await _ref.read(nightsProvider).loadAnew();
  }

  /// Android has no question to ask about this: when it does not let the app yet, the person is
  /// sent to the page where they allow it, and reading begins when they come back having done so.
  /// False when this phone has no such page.
  Future<bool> switchOn() async {
    _asked = false;
    if (await _usage.allowed() ?? false) {
      await _set(on: true);
      return true;
    }
    _asked = await _usage.openAccess();
    return _asked;
  }

  /// What the server has stays there. It is removed on the page „Czas”.
  Future<void> switchOff() {
    _asked = false;
    return _set(on: false);
  }

  Future<void> _set({required bool on}) async {
    await _device.setScreen(on: on);
    await loadAnew();
    // Whether the phone is read every hour depends on this too.
    if (!isGone) await _ref.read(nightsProvider).loadAnew();
  }

  /// Where the person can change what Android lets the app see. False when this phone has no such page.
  Future<bool> openAccess() => _usage.openAccess();
}
