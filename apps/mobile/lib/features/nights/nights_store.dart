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

final nightsProvider = personalStore(NightsStore.new);

/// How far back the nights on the screen go, the same as in the browser.
const _daysShown = 60;

/// How far back the phone is read. Android shows an app nothing from more than 30 days before it
/// was first allowed to look.
const daysRead = 30;

/// Nights measured by a strap or a watch. Its app leaves them in Health Connect on this phone. Here
/// they are read, the server is told of those it does not know yet, and what the server has is
/// shown, also when it came from another phone. No copy is kept: without a connection there are
/// the nights in Health Connect itself.
class NightsStore extends PersonalStore {
  NightsStore(super.ref) : _ref = ref, _health = ref.read(healthProvider), _device = ref.read(deviceProvider);

  final Ref _ref;
  final HealthStore _health;
  final DeviceSettings _device;

  /// Oldest first.
  List<Night> nights = const [];
  bool loaded = false;
  String? errorKey;

  /// Whether this phone can read nights at all. null until it is asked.
  bool? available;

  /// Whether it does: the person wants it here, and Android lets the app.
  bool here = false;

  /// Whether Android failed to hand over what it has.
  bool unreadable = false;

  /// The apps that left nights on this phone, with their names, and the one they are taken from.
  Map<String, String> sources = const {};
  String? source;

  /// How many nights that one left in the last [daysRead] days.
  int found = 0;

  Future<void>? _loading;

  /// The night that ended on a day, when there is one.
  Night? nightOf(LocalDate date) => nights.where((night) => night.date == date).firstOrNull;

  /// Two screens may ask at once; they wait for the same answer.
  Future<void> load() => _loading ??= _load().whenComplete(() => _loading = null);

  /// After something changed here: a load that began before may not have seen it.
  Future<void> _loadAnew() async {
    await _loading;
    await load();
  }

  Future<void> _load() async {
    errorKey = null;
    final measured = await _measured();
    if (isGone) return;
    changed();
    try {
      await sendFirst();
      final today = currentDate;
      // The person may have woken up before the hour their day begins at, or further east.
      final known = (await api.listNights(from: addDays(today, -_daysShown), to: addDays(today, 1))).items;
      if (isGone) return;
      final news = nightChanges(known, measured);
      _show(known, news);
      await _tell(news);
    } on Object catch (error) {
      // What the strap left on this phone is there without the server. It is told next time.
      if (measured.isNotEmpty) {
        _show(nights, nightChanges(nights, measured));
      } else if (!loaded) {
        errorKey = problemMessageKey(error);
        changed();
      }
    }
  }

  void _show(List<Night> known, NightChanges news) {
    nights = withChanges(known, news, DateTime.now().toUtc().toIso8601String());
    loaded = true;
    changed();
  }

  /// The nights on this phone: of the app the person chose, or of the one that left the most.
  Future<Map<LocalDate, NightInput>> _measured() async {
    final can = await _health.available();
    final allowed = _device.health && await _health.allowed();
    final read = allowed ? await _read() : const HealthRecords();
    final records = read ?? const HealthRecords();
    final left = nightSources(records);
    final from = _device.healthSource ?? left.firstOrNull;
    final measured = from == null ? const <LocalDate, NightInput>{} : nightsFrom(records, from);
    available = can;
    here = allowed;
    unreadable = read == null;
    sources = {
      for (final app in {?from, ...left}) app: records.apps[app] ?? app,
    };
    source = from;
    found = measured.length;
    return measured;
  }

  /// null when Android did not manage to hand it over.
  Future<HealthRecords?> _read() async {
    // From noon, when hardly anybody sleeps: the first night read has to be whole.
    final from = momentOf(addDays(currentDate, -daysRead), '12:00', zoneNamed(session.timeZone));
    try {
      return await _health.read(from, DateTime.now());
    } on PlatformException catch (error) {
      debugPrint('Nights could not be read: $error');
      return null;
    }
  }

  /// Habits kept by sleeping long enough are ticked off by the server, so the day is asked for again.
  Future<void> _tell(NightChanges news) async {
    if (news.save.isEmpty && news.remove.isEmpty) return;
    for (final MapEntry(key: date, value: night) in news.save.entries) {
      if (await queue('PUT', ApiPath.putNight(date: date), 'night:$date', night.toJson()) == null) return;
    }
    for (final date in news.remove) {
      if (await queue('DELETE', ApiPath.deleteNight(date: date), 'night:$date') == null) return;
    }
    if (!isGone && _ref.exists(todayProvider)) await _ref.read(todayProvider).load();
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

  Future<void> choose(String app) async {
    await _device.setHealthSource(app);
    await _loadAnew();
  }

  /// Where the person can change what Android lets the app read.
  Future<void> openSettings() => _health.openSettings();
}
