import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/personal_store.dart';
import '../../app/strap.dart';
import '../../domain/dates.dart';
import 'nights_store.dart';
import 'signals_store.dart';
import 'strap_diary.dart';
import 'strap_pulse.dart';
import 'strap_talk.dart';
import 'strap_visit.dart';

final strapProvider = personalStore(StrapStore.new);

/// How patient the app is with the strap. Only tests change it.
final strapPaceProvider = Provider<StrapPace>((ref) => const StrapPace());

/// How long a strap is looked for before the person is told that there is none.
const _longestLook = Duration(minutes: 1);

/// Opening the app again within this time is no reason to visit the strap again.
const _oftenEnough = Duration(minutes: 10);

/// The strap this phone reads over Bluetooth: finding and pairing it, visiting it while the app is
/// open, and listening to the pulse while somebody trains. Its nights are shown with all the others (NightsStore).
class StrapStore extends PersonalStore {
  StrapStore(super.ref) : _ref = ref, _radio = ref.read(strapRadioProvider), _pace = ref.read(strapPaceProvider);

  final Ref _ref;
  final StrapRadio _radio;
  final StrapPace _pace;

  // The person may change their time zone meanwhile.
  StrapDiary get _diary => StrapDiary(db, zoneNamed(session.timeZone));

  /// Whether this phone can do it at all. null until it is asked.
  bool? available;

  /// null when none is paired.
  PairedStrap? strap;

  /// The moment of the last second there is of it on this phone.
  DateTime? reaches;

  /// What is missing next to the nights of the last days, by the day, so that there is no night.
  Map<LocalDate, List<MissingHours>> missing = const {};

  /// Whether one is being looked for, and those that were found.
  bool looking = false;
  List<FoundStrap> found = const [];

  /// The address of the one being paired.
  String? pairing;

  /// Whether the strap is being visited, and up to which moment its seconds are here.
  bool visiting = false;
  DateTime? upTo;

  /// What went wrong last.
  StrapTrouble? trouble;

  bool get hasNews => visiting || trouble != null;

  /// The pulse now, while somebody trains ([follow]). null when there is none, or none any more.
  late final StrapPulse pulse = StrapPulse(open: _listen, visit: () => _visit, pace: _pace);

  Future<void>? _visit;
  StrapTalk? _talk;
  StreamSubscription<FoundStrap>? _look;
  Timer? _lookEnds;

  Future<void> load() async {
    final can = await _radio.available();
    final paired = await fromPhone(_diary.strap);
    final last = await fromPhone(_diary.reaches);
    final holes = await fromPhone(_diary.missing);
    if (isGone) return;
    available = can;
    strap = paired;
    reaches = last;
    missing = holes ?? const {};
    changed();
  }

  /// Fetches what is new in the strap, when there is one. Whoever asks while it is being done waits
  /// for the same visit. [asked]: by the person, and not by the app being opened. They are there to
  /// answer Android then, also when the strap and the phone have to get to know each other anew.
  Future<void> visit({bool asked = false}) => _visit ??= _visitNow(asked: asked).whenComplete(() => _visit = null);

  Future<void> _visitNow({required bool asked}) async {
    await load();
    if (isGone || available != true || strap == null) return;
    final PairedStrap(:address, :visitedAt, :emptied) = strap!;
    if (asked) {
      if (await _ready()) await _go(meet: address);
    } else if (!emptied || visitedAt == null || DateTime.now().difference(visitedAt) >= _oftenEnough) {
      await _go();
    }
  }

  /// Shows the pulse until [unfollow]. Whatever it needs has to be there already: nobody is asked
  /// for anything in the middle of a workout.
  Future<void> follow() async {
    if (available == null || strap == null) await load();
    if (!isGone && available == true && strap != null) pulse.start();
  }

  Future<void> unfollow() => pulse.stop();

  Future<StrapTalk?> _listen() async {
    try {
      final address = strap?.address;
      if (isGone || address == null || !await _radio.allowed()) return null;
      return await StrapTalk.open(_radio, address, mayPair: false, pace: _pace);
    } on Object catch (error) {
      debugPrint('The strap cannot be listened to: $error');
      return null;
    }
  }

  /// Fetches the last minutes of a workout right after it, whenever the strap was visited last.
  Future<void> afterWorkout() async {
    await _visit;
    if (isGone || available != true || strap == null) return;
    await (_visit ??= _go().whenComplete(() => _visit = null));
  }

  /// Android may ask the person two things first: whether the app may use Bluetooth, and whether to switch it on.
  Future<bool> _ready() async {
    final why = !await _radio.ask()
        ? StrapTrouble.denied
        : !await _radio.switchOn()
        ? StrapTrouble.off
        : null;
    if (isGone) return false;
    trouble = why;
    changed();
    return why == null;
  }

  Future<void> _go({String? meet}) async {
    visiting = true;
    trouble = null;
    changed();
    try {
      final over = meet == null ? await pulse.held : null;
      await visitStrap(
        _radio,
        _diary,
        meet: meet,
        pace: _pace,
        until: () => isGone,
        over: over,
        onOpen: (talk) {
          _talk = talk;
          if (over == null) pulse.joined(talk);
        },
        onNews: _takeIn,
        onKept: (moment) {
          upTo = moment;
          changed();
        },
      );
    } on Object catch (error) {
      if (isGone) return;
      debugPrint('The visit to the strap ended: $error');
      trouble = error is StrapProblem ? error.trouble : StrapTrouble.lost;
    } finally {
      _talk = null;
      pairing = upTo = null;
      visiting = false;
      changed();
    }
  }

  /// The strap does not wait for long, so the server hears of it on the side.
  Future<void> _takeIn() async {
    final paired = await fromPhone(_diary.strap);
    final last = await fromPhone(_diary.reaches);
    final holes = await fromPhone(_diary.missing);
    if (isGone) return;
    strap = paired;
    reaches = last;
    missing = holes ?? const {};
    if (paired != null) pairing = null;
    changed();
    unawaited(_ref.read(nightsProvider).loadAnew());
    unawaited(_ref.read(signalsProvider).loadAnew());
  }

  /// Looks for straps within reach.
  Future<void> look() async {
    found = const [];
    stopLooking();
    if (!await _ready()) return;
    looking = true;
    _look = _radio.look().listen((strap) {
      if (found.any((other) => other.address == strap.address)) return;
      found = [...found, strap];
      changed();
    }, onError: (Object error) => _failed(error is StrapProblem ? error.trouble : StrapTrouble.away));
    _lookEnds = Timer(_longestLook, () => found.isEmpty ? _failed(StrapTrouble.away) : stopLooking());
    changed();
  }

  void _failed(StrapTrouble why) {
    trouble = why;
    stopLooking();
  }

  void stopLooking() {
    unawaited(_look?.cancel());
    _look = null;
    _lookEnds?.cancel();
    _lookEnds = null;
    looking = false;
    changed();
  }

  /// Pairs a strap with this phone, and fetches what it holds. Done when the first visit is over;
  /// [strap] is there as soon as they know each other.
  Future<void> pair(FoundStrap found) async {
    stopLooking();
    pairing = found.address;
    changed();
    await unfollow();
    await _talk?.close();
    await _visit;
    if (isGone) return;
    await (_visit = _go(meet: found.address).whenComplete(() => _visit = null));
  }

  /// The strap is not visited any more, and nothing of it stays on the phone. The nights the server
  /// has stay there, like everything the person wrote down.
  Future<void> leave() async {
    strap = null;
    changed();
    await unfollow();
    await _talk?.close();
    await _visit;
    await _diary.forget();
    if (isGone) return;
    strap = trouble = reaches = null;
    missing = const {};
    changed();
    await _ref.read(nightsProvider).loadAnew();
  }

  /// Where the person can change what Android lets the app do, and where a pairing that no longer works can be removed.
  Future<void> openSettings() => _radio.openSettings();
  Future<void> openPairings() => _radio.openPairings();

  @override
  void dispose() {
    unawaited(_look?.cancel());
    _lookEnds?.cancel();
    unawaited(_talk?.close());
    pulse.dispose();
    super.dispose();
  }
}
