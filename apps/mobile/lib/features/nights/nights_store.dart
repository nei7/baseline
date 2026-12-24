import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../api/problem.dart';
import '../../api/schema.g.dart';
import '../../app/health.dart';
import '../../app/personal_store.dart';
import '../../app/providers.dart';
import '../../app/usage.dart';
import '../../domain/dates.dart';
import '../../domain/nights.dart';
import '../screen/screen_store.dart';
import '../screen/screen_sync.dart';
import '../today/today_store.dart';
import 'night_sync.dart';
import 'signal_sync.dart';
import 'strap_diary.dart';
import 'strap_store.dart';

final nightsProvider = personalStore(NightsStore.new);

/// How many days back the nights on the screen go, the same as in the browser. Two months make a
/// chart, and have the usual range of every night in their second half.
enum NightPeriod {
  months(60),
  year(365),
  all(36500);

  const NightPeriod(this.days);
  final int days;
}

/// Nights measured by straps and watches: by the strap this phone reads itself (StrapStore), and by
/// those whose apps leave them in Health Connect. Here they are passed on to the server, and what the
/// server has is shown, also when it came from elsewhere. Of those from Health Connect no copy is
/// kept: without a connection there they are.
class NightsStore extends PersonalStore {
  NightsStore(super.ref) : _ref = ref, _health = ref.read(healthProvider), _usage = ref.read(usageProvider), _device = ref.read(deviceProvider);

  final Ref _ref;
  final HealthStore _health;
  final UsageStore _usage;
  final DeviceSettings _device;

  /// Oldest first.
  List<Night> nights = const [];

  /// What measures them, the main one first.
  List<Tracker> trackers = const [];

  /// The nights that were looked at closely, by their day: each with its timeline and its pulse. Like
  /// the nights themselves they are only in memory, and gone when the app is closed.
  final Map<LocalDate, NightDetail> _details = {};

  /// The server knows no nights by the day: an older one, which is not asked again until the nights are.
  bool _withoutDetails = false;

  /// The nights in [nights] the server said. The others are what this phone measured, shown in their
  /// place until the server answers.
  Set<Night> _said = Set.identity();

  /// How far back [nights] go. Only the page about sleep asks for more than the last months, and only while it is open.
  NightPeriod period = NightPeriod.months;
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

  /// The nights of the last [daysRead] days that are on this phone: of its strap, and of other apps.
  NightsInput? ofStrap;
  List<NightsInput> ofApps = const [];
  List<NightsInput> get measured => [?ofStrap, ...ofApps];

  /// What this phone goes by on the server, while it sends how long it was in use.
  String? _phone;

  /// Why the server did not get it, when it did not.
  String? unsentKey;

  Future<void>? _loading;

  /// The night that ended on a day, when there is one.
  Night? nightOf(LocalDate date) => nights.where((night) => night.date == date).firstOrNull;

  /// Whether the server said this night, and not this phone in its place.
  bool saidByServer(Night night) => _said.contains(night);

  /// What is known of a night beyond the list, as long as it is still the same night there. What this
  /// phone measured is the same night when the same tracker says it began and ended at the same
  /// moments: otherwise the timeline would go away each time the server is asked.
  NightDetail? detailOf(LocalDate date) {
    final (detail, night) = (_details[date], nightOf(date));
    if (detail == null || night == null) return null;
    final known = detail.night;
    if (saidByServer(night)) return known.updatedAt == night.updatedAt ? detail : null;
    bool sameMoment(String a, String b) => DateTime.parse(a).millisecondsSinceEpoch == DateTime.parse(b).millisecondsSinceEpoch;
    return known.tracker == night.tracker && sameMoment(known.startedAt, night.startedAt) && sameMoment(known.endedAt, night.endedAt) ? detail : null;
  }

  /// Asks for the timeline and the pulse of a night. Answers whether they are there: a server from
  /// before it could answer, or one that cannot be reached, leaves the night as the list has it.
  Future<bool> loadDetail(LocalDate date) async {
    if (_withoutDetails) return false;
    // A night this phone shows in place of the server's is not asked about. The server may not have
    // it yet, and its "no night on this day" cannot be told from the answer of a server from before.
    final shown = nightOf(date);
    if (shown == null || !saidByServer(shown)) return detailOf(date) != null;
    try {
      final detail = await api.getNight(date: date);
      if (isGone) return false;
      _details[date] = detail;
      // Measured anew since the list was asked for: then the list has the night as it is now, too.
      nights = [
        for (final night in nights) night.date == date && saidByServer(night) && night.updatedAt.compareTo(detail.night.updatedAt) < 0 ? detail.night : night,
      ];
      _said.add(detail.night);
      changed();
      return true;
    } on Object catch (error) {
      if (error case ApiProblem(status: 404)) _withoutDetails = true;
      return !isGone && detailOf(date) != null;
    }
  }

  /// What a tracker is called: by the server, or by this phone while the server cannot be asked.
  String nameOf(String tracker) =>
      trackers.where((known) => known.id == tracker).firstOrNull?.name ??
      measured.map((nights) => nights.tracker!).where((here) => here.id == tracker).firstOrNull?.name ??
      tracker;

  /// When the server last heard of any of them.
  String? get syncedAt => ([...trackers.map((tracker) => tracker.syncedAt).nonNulls]..sort()).lastOrNull;

  /// Whether it is the strap this phone reads itself.
  bool isOfStrap(Tracker tracker) => ofStrap?.tracker?.id == tracker.id;

  /// Whether it is an app whose nights are read on this phone.
  bool isOfApp(Tracker tracker) => ofApps.any((nights) => nights.tracker?.id == tracker.id);

  /// Whether it is this phone, and the time it was in use is read here.
  bool isThisPhone(Tracker tracker) => tracker.id == _phone;

  /// Two screens may ask at once; they wait for the same answer.
  Future<void> load() => _loading ??= _load().whenComplete(() => _loading = null);

  /// After something changed here: a load that began before may not have seen it.
  Future<void> loadAnew() async {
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

  /// Whether some tracker has more nights than are shown.
  bool get hasMore => trackers.any((tracker) => tracker.nights > nights.where((night) => night.tracker == tracker.id).length);

  /// Goes back as far as [next]. False when it did not work, and then what was here stays.
  Future<bool> show(NightPeriod next) async {
    final before = period;
    period = next;
    changed();
    try {
      await _ask();
      return true;
    } on Object {
      if (period == next) period = before;
      return false;
    } finally {
      changed();
    }
  }

  Future<void> _ask() async {
    final asked = period;
    // The person may have woken up before the hour their day begins at, or further east.
    Future<List<Night>> until(LocalDate day) async => (await api.listNights(from: addDays(day, -asked.days), to: addDays(day, 1))).items;
    final lately = await until(currentDate);
    final all = (await api.listTrackers()).items;
    // Nothing lately, though there were nights before: a strap put away, or a copy from another app. Then the last there were are shown.
    final last = (all.map((tracker) => tracker.lastNight).nonNulls.toList()..sort()).lastOrNull;
    final known = lately.isEmpty && last != null ? await until(last) : lately;
    // Another period was chosen meanwhile, and asks for itself.
    if (isGone || asked != period) return;
    nights = known;
    trackers = all;
    loaded = true;
    _said = Set.identity()..addAll(known);
    _withoutDetails = false;
    if (here || ofStrap != null) await _device.setTrackers([for (final tracker in all) tracker.id]);
  }

  /// Habits kept by sleeping long enough are ticked off by the server, so the day is asked for again.
  Future<void> _askForDay() async {
    if (!isGone && _ref.exists(todayProvider)) await _ref.read(todayProvider).load();
  }

  Future<void> _measure() async {
    final can = await _health.available();
    final allowed = _device.health && await _health.allowed();
    final signals = await signalsRead(_health, _device);
    final screen = await screenRead(_usage, _device);
    final closed = allowed || signals.steps || signals.heart ? await _health.allowedWhileClosed() : null;
    final found = allowed ? await _read() : const <NightsInput>[];
    final diary = StrapDiary(db, zoneNamed(session.timeZone));
    final strap = await fromPhone(diary.strap);
    final strapNights = strap == null ? null : await fromPhone(() => diary.nightsOf(strap));
    final phone = screen ? await _device.phoneTracker() : null;
    if (isGone) return;
    available = can;
    here = allowed;
    whileClosed = closed;
    unreadable = found == null;
    ofApps = found ?? const [];
    ofStrap = strapNights;
    _phone = phone;
    // How the phone was used is not in Health Connect: a closed app may read it without being let in there.
    await _health.syncHourly(on: strap != null || (closed ?? false) || screen);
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
    await loadAnew();
    return true;
  }

  /// The nights the server has stay there, like everything the person wrote down.
  Future<void> switchOff() async {
    await _device.setHealth(on: false);
    await loadAnew();
  }

  /// False when Android does not let the app read while it is closed, now or since before.
  Future<bool> alsoWhileClosed() async {
    final allowed = await _health.askWhileClosed();
    await loadAnew();
    return allowed;
  }

  /// What it measured counts where several did.
  Future<void> choose(Tracker tracker, Signal signal) async {
    await api.chooseTracker(
      body: TrackerChoice(id: tracker.id, signal: signal),
    );
    await loadAnew();
    await _askForDay();
  }

  /// Shows a tracker as one with [to], or takes it apart when there is none.
  Future<void> join(Tracker tracker, Tracker? to) async {
    await api.joinTracker(
      id: tracker.id,
      body: TrackerJoin(to: to?.id),
    );
    await loadAnew();
    await _askForDay();
  }

  /// Takes away a tracker with all it measured. One this phone reads is read no more, because otherwise
  /// all of it would be back within the hour: the strap is let go, an app is left out, and the time
  /// this phone was in use is switched off.
  Future<void> remove(Tracker tracker) async {
    if (isOfStrap(tracker)) await _ref.read(strapProvider).leave();
    final before = _device.healthLeftOut;
    if (isOfApp(tracker)) await _device.setHealthLeftOut({...before, tracker.id});
    final signalsBefore = _device.signalsLeftOut;
    if (_device.readHere.contains(tracker.id)) await _device.setSignalsLeftOut({...signalsBefore, tracker.id});
    final screenHere = isThisPhone(tracker);
    if (screenHere) await _device.setScreen(on: false);
    // It may be sending them right now.
    await _loading;
    if (screenHere) await _ref.read(screenProvider).loadAnew();
    try {
      await api.removeTracker(id: tracker.id);
    } on Object {
      await _device.setHealthLeftOut(before);
      await _device.setSignalsLeftOut(signalsBefore);
      if (screenHere) await _device.setScreen(on: true);
      rethrow;
    }
    await loadAnew();
    await _askForDay();
  }

  /// Where the person can change what Android lets the app read.
  Future<void> openSettings() => _health.openSettings();
}
