import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../api/problem.dart';
import '../../api/schema.g.dart';
import '../../app/health.dart';
import '../../app/personal_store.dart';
import '../../app/providers.dart';
import '../../domain/dates.dart';
import '../../domain/nights.dart';
import '../today/today_store.dart';
import 'night_sync.dart';

final nightsProvider = personalStore(NightsStore.new);

/// How far back the nights on the screen go, the same as in the browser.
const _daysShown = 60;

/// Nights measured by straps and watches. Their apps leave them in Health Connect on this phone.
/// Here they are read and passed on to the server, and what the server has is shown, also when it
/// came from elsewhere. No copy is kept: without a connection there are the nights in Health
/// Connect itself.
class NightsStore extends PersonalStore {
  NightsStore(super.ref) : _ref = ref, _health = ref.read(healthProvider), _device = ref.read(deviceProvider);

  final Ref _ref;
  final HealthStore _health;
  final DeviceSettings _device;

  /// Oldest first.
  List<Night> nights = const [];

  /// What measures them, the main one first.
  List<Tracker> trackers = const [];
  bool loaded = false;
  String? errorKey;

  /// Whether this phone can read nights at all. null until it is asked.
  bool? available;

  /// Whether it does: the person wants it here, and Android lets the app.
  bool here = false;

  /// Whether it does so while the app is closed too. null when this Android cannot do that.
  bool? whileClosed;

  /// Whether Android failed to hand over what it has.
  bool unreadable = false;

  /// What the apps on this phone measured in the last [daysRead] days.
  List<NightsInput> measured = const [];

  /// Why the server did not get it, when it did not.
  String? unsentKey;

  Future<void>? _loading;

  /// The night that ended on a day, when there is one.
  Night? nightOf(LocalDate date) => nights.where((night) => night.date == date).firstOrNull;

  Tracker? trackerOf(Night night) => trackers.where((tracker) => tracker.id == night.tracker).firstOrNull;

  /// When the server last heard of any of them.
  String? get syncedAt => ([...trackers.map((tracker) => tracker.syncedAt).nonNulls]..sort()).lastOrNull;

  /// Whether its nights are read on this phone, or sent by something else.
  bool readsHere(Tracker tracker) => measured.any((nights) => nights.tracker?.id == tracker.id);

  /// Two screens may ask at once; they wait for the same answer.
  Future<void> load() => _loading ??= _load().whenComplete(() => _loading = null);

  /// After something changed here: a load that began before may not have seen it.
  Future<void> _loadAnew() async {
    await _loading;
    await load();
  }

  Future<void> _load() async {
    errorKey = null;
    await _measure();
    if (isGone) return;
    // What is on this phone is there without the server, and before it answers.
    if (measured.isNotEmpty) {
      nights = withMeasured(nights, measured, _device.trackers);
      loaded = true;
    }
    changed();
    final sent = await sendNights(api, measured);
    if (isGone) return;
    unsentKey = sent.problem == null ? null : problemMessageKey(sent.problem!);
    try {
      if (sent.problem case ApiProblem(isNetwork: true)) throw ApiProblem.network;
      await _ask();
    } on Object catch (error) {
      if (!loaded) errorKey = problemMessageKey(error);
    }
    changed();
    if (sent.changed > 0) await _askForDay();
  }

  Future<void> _ask() async {
    final today = currentDate;
    // The person may have woken up before the hour their day begins at, or further east.
    final known = (await api.listNights(from: addDays(today, -_daysShown), to: addDays(today, 1))).items;
    final all = (await api.listTrackers()).items;
    if (isGone) return;
    nights = known;
    trackers = all;
    loaded = true;
    if (here) await _device.setTrackers([for (final tracker in all) tracker.id]);
  }

  /// Habits kept by sleeping long enough are ticked off by the server, so the day is asked for again.
  Future<void> _askForDay() async {
    if (!isGone && _ref.exists(todayProvider)) await _ref.read(todayProvider).load();
  }

  Future<void> _measure() async {
    final can = await _health.available();
    final allowed = _device.health && await _health.allowed();
    final closed = allowed ? await _health.allowedWhileClosed() : null;
    final found = allowed ? await _read() : const <NightsInput>[];
    if (isGone) return;
    available = can;
    here = allowed;
    whileClosed = closed;
    unreadable = found == null;
    measured = found ?? const [];
    await _health.syncHourly(on: closed ?? false);
  }

  /// null when Android did not manage to hand it over.
  Future<List<NightsInput>?> _read() async {
    try {
      return await readNights(_health, session, _device);
    } on PlatformException catch (error) {
      debugPrint('Nights could not be read: $error');
      return null;
    }
  }

  /// False when Android does not let the app read sleep, now or since before.
  Future<bool> switchOn() async {
    if (!await _health.ask()) return false;
    await _device.setHealth(on: true);
    await _loadAnew();
    return true;
  }

  /// The nights the server has stay there, like everything the person wrote down.
  Future<void> switchOff() async {
    await _device.setHealth(on: false);
    await _loadAnew();
  }

  /// False when Android does not let the app read while it is closed, now or since before.
  Future<bool> alsoWhileClosed() async {
    final allowed = await _health.askWhileClosed();
    await _loadAnew();
    return allowed;
  }

  /// Its night counts on a day measured by several.
  Future<void> choose(Tracker tracker) async {
    await api.chooseTracker(body: TrackerChoice(id: tracker.id));
    await _loadAnew();
    await _askForDay();
  }

  /// Takes away a tracker with its nights. An app this phone reads is left out from then on,
  /// because otherwise its nights would be back within the hour.
  Future<void> remove(Tracker tracker) async {
    final before = _device.healthLeftOut;
    if (readsHere(tracker)) await _device.setHealthLeftOut({...before, tracker.id});
    // It may be sending them right now.
    await _loading;
    try {
      await api.removeTracker(id: tracker.id);
    } on Object {
      await _device.setHealthLeftOut(before);
      rethrow;
    }
    await _loadAnew();
    await _askForDay();
  }

  /// Where the person can change what Android lets the app read.
  Future<void> openSettings() => _health.openSettings();
}
