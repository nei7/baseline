/// The conversation with a WHOOP 5.0 strap: getting to know each other, its clock, and the history
/// it holds. The strap gives the history away only once. What it was told to forget is gone for
/// good, so nothing is confirmed before it is stored on the phone.
library;

import 'dart:async';
import 'dart:collection';
import 'dart:convert';
import 'dart:typed_data';

import 'package:collection/collection.dart';
import 'package:flutter/foundation.dart' show debugPrint;

import '../../app/strap.dart';
import '../../domain/strap_frames.dart';

/// What a strap says about itself.
typedef StrapFacts = ({String serial, String firmware, int? battery});

/// Takes the seconds of a burst, and what happened to the strap meanwhile.
typedef KeepBurst = Future<void> Function(List<StrapSecond> seconds, List<StrapNote> notes);

/// How long to wait for what. Only tests are in more of a hurry.
class StrapPace {
  const StrapPace({
    this.settle = const Duration(milliseconds: 600),
    this.again = const Duration(milliseconds: 1500),
    this.answer = const Duration(seconds: 5),
    this.begin = const Duration(seconds: 10),
    this.silence = const Duration(seconds: 30),
  });

  /// After connecting or pairing, and before the first question.
  final Duration settle;

  /// Before something refused is tried once more: the strap may still be busy with the pairing.
  final Duration again;

  /// For an answer.
  final Duration answer;

  /// For the history to begin. A strap with nothing to give says so within a second or two.
  final Duration begin;

  /// For the history to go on.
  final Duration silence;
}

/// A clock further off than this is put right: a strap that does not know the time writes nothing down.
const _clockMayBeOff = Duration(seconds: 5);

/// How often a burst that came in pieces is asked for again, before what there is of it has to do.
const _triesOfBurst = 3;

/// So many pages may stay behind in the strap: it counts in pages, and is still writing the last ones.
const _pagesLeft = 6;

/// How often the history is asked for in vain before the strap is taken to keep it to itself: real
/// ones have been seen to miss the first question after connecting.
const _triesOfHistory = 2;

class StrapTalk {
  StrapTalk._(this._link, this._pace) {
    _link.heard.listen(
      (heard) {
        final (voice, piece) = heard;
        // What happens on the strap right now (a tap, the charger) is no part of the history.
        if (voice == StrapVoice.events) return;
        if (voice == StrapVoice.heart) return _pulses.add(pulseIn(piece));
        _readers[voice]!.take(piece).forEach(_take);
        if (_said.isNotEmpty) _news();
      },
      onDone: () {
        _gone = true;
        unawaited(_pulses.close());
        _news();
      },
    );
  }

  final StrapLink _link;
  final StrapPace _pace;
  final _readers = {StrapVoice.replies: FrameReader(), StrapVoice.data: FrameReader()};
  final _pulses = StreamController<int?>.broadcast();
  final _said = Queue<StrapMessage>();
  Completer<void>? _waiting;
  bool _gone = false;
  int _orders = 0;
  Future<void> _busy = Future.value();

  /// Connects to a strap and has it speak. Pairing takes the person, whom Android asks, so it
  /// happens only when they are there ([mayPair]). Throws a [StrapProblem], with nothing left open.
  static Future<StrapTalk> open(StrapRadio radio, String address, {required bool mayPair, StrapPace pace = const StrapPace()}) async {
    final link = await radio.connect(address);
    try {
      if (!link.paired) {
        if (!mayPair) throw const StrapProblem(StrapTrouble.refused, 'not paired');
        await link.pair();
      }
      await Future<void>.delayed(pace.settle);
      final talk = StrapTalk._(link, pace);
      for (final voice in const [StrapVoice.replies, StrapVoice.data, StrapVoice.events]) {
        await talk._listen(voice);
      }
      await Future<void>.delayed(pace.settle);
      return talk;
    } on Object {
      await link.close();
      rethrow;
    }
  }

  Future<void> close() => _link.close();

  /// The pulse as it is now, about every second, until the connection ends. null while none is found.
  /// It has to be asked for ([tellPulse]) by an app the strap knows ([hello], [greet]), and may be
  /// while the strap gives its history. A 5.0 tells it among everything else it says. One that
  /// tells it the way every strap for the heart does has to be listened to as well ([listenToHeart]).
  /// A strap may stop telling it by itself, and has to be asked again then.
  Stream<int?> get pulses => _pulses.stream;
  Future<void> listenToHeart() => _listen(StrapVoice.heart);

  /// Whatever the strap answers is not waited for: that would take the history out of the hands of a visit.
  Future<void> tellPulse({required bool on}) => _order(StrapOrder.pulse, [if (on) 1 else 0]);

  /// Introduces the app and leaves the clock alone, for a connection that is there for the pulse
  /// only. The answer is not waited for either.
  Future<void> hello() => _order(StrapOrder.hello, const [1]);

  /// The phone does one thing at a time with a connection and refuses a second one, but a visit and
  /// the pulse may share it. So each waits for the one before.
  Future<T> _alone<T>(Future<T> Function() what) {
    final mine = _busy.then((_) => what());
    _busy = mine.then((_) {}, onError: (_) {});
    return mine;
  }

  /// A strap that has just been paired may refuse for a moment.
  Future<void> _listen(StrapVoice voice, {int tries = 3}) async {
    try {
      await _alone(() => _link.listen(voice));
    } on StrapProblem catch (problem) {
      if (problem.trouble != StrapTrouble.refused || tries == 1) rethrow;
      await Future<void>.delayed(_pace.again);
      await _listen(voice, tries: tries - 1);
    }
  }

  /// The pulse of the moment comes in the middle of the answers and the history and is no part of
  /// them: it must not pass for a part of a burst.
  void _take(Uint8List content) {
    if (LivePulse.read(content) case LivePulse(:final pulse)) return _pulses.add(pulse);
    final said = StrapMessage.read(content);
    if (said == null) return;
    // Nobody waits for this answer, so here is the only place to learn that the pulse will not come.
    if (said case StrapReply(done: false, pending: false, :final order, :final unsupported) when order == StrapOrder.pulse.number) {
      debugPrint('The strap will not tell its pulse: ${unsupported ? 'it knows no such order' : 'it failed'}');
    }
    _said.add(said);
  }

  void _news() {
    final waiting = _waiting;
    _waiting = null;
    waiting?.complete();
  }

  /// The next thing the strap says. null when it says nothing for that long.
  Future<StrapMessage?> _next(Duration within) async {
    if (_said.isEmpty && !_gone) {
      await (_waiting = Completer<void>()).future.timeout(within, onTimeout: () => _waiting = null);
    }
    if (_said.isNotEmpty) return _said.removeFirst();
    if (_gone) throw const StrapProblem(StrapTrouble.lost);
    return null;
  }

  Future<void> _order(StrapOrder order, [List<int> details = const []]) => _alone(() => _link.send(orderFrame(order, ++_orders, details)));

  /// What the strap answers; null when it does not.
  Future<StrapReply?> _ask(StrapOrder order, [List<int> details = const []]) async {
    _said.clear();
    await _order(order, details);
    final patience = Stopwatch()..start();
    while (patience.elapsed < _pace.answer) {
      final said = await _next(_pace.answer - patience.elapsed);
      if (said is StrapReply && said.order == order.number && !said.pending) return said;
    }
    return null;
  }

  Future<StrapFacts> facts() async {
    Future<String> text(StrapFact fact) async => utf8.decode(await _alone(() => _link.read(fact)), allowMalformed: true).replaceAll('\u0000', '').trim();
    return (
      serial: await text(StrapFact.serial),
      firmware: await text(StrapFact.firmware),
      battery: (await _alone(() => _link.read(StrapFact.battery))).firstOrNull,
    );
  }

  /// Introduces the app and puts the clock of the strap right.
  Future<void> greet(DateTime Function() now) async {
    final hello = await _ask(StrapOrder.hello, const [1]);
    final clock = await _ask(StrapOrder.readClock);
    if (hello == null && clock == null) throw const StrapProblem(StrapTrouble.silent);
    // One that could not read its clock answers too, with whatever lay there before.
    final there = clock != null && clock.done ? clock.clock : null;
    if (there == null || there.difference(now()).abs() > _clockMayBeOff) await _ask(StrapOrder.setClock, clockDetails(now()));
  }

  /// Fetches what the strap has written down since it was last asked, oldest first. [keep] stores a
  /// burst for good, and only then may the strap forget it. False when [until] came before the end:
  /// the rest stays in the strap for another time.
  Future<bool> fetch(KeepBurst keep, {required bool Function() until}) async {
    // Asked before anything is handed over, too: that is the order real straps are known to follow.
    var left = await _pages();
    var (all, inVain) = (0, 0);
    while (true) {
      final round = await _round(keep, until);
      if (round == null) return false;
      final before = left;
      left = await _pages();
      if (left == null ? round.ended : left <= _pagesLeft) return true;
      all += round.parts;
      if (round.parts > 0) {
        inVain = 0;
        // It was told to forget, and has as much as before: asking on would never end.
        if (before != null && left != null && left >= before) return false;
      } else if (++inVain < _triesOfHistory) {
        await Future<void>.delayed(_pace.again);
      } else if (all > 0) {
        return false;
      } else {
        throw left == null ? const StrapProblem(StrapTrouble.silent, 'no history') : StrapProblem(StrapTrouble.locked, '$left pages');
      }
    }
  }

  /// How many pages of history the strap still holds; null when it does not say.
  Future<int?> _pages() async => (await _ask(StrapOrder.range))?.waiting;

  /// Until the strap has nothing more to say: how many parts came, and whether it said that this was
  /// the end. null when there was no more time.
  Future<({int parts, bool ended})?> _round(KeepBurst keep, bool Function() until) async {
    final (seconds, notes) = (<StrapSecond>[], <StrapNote>[]);
    var begun = false;
    var (parts, all) = (0, 0);
    int? strange;
    Uint8List? kept;
    // How many parts of a burst came at each try, and whether the number the strap gives can be relied on.
    final came = <int>[];
    var exact = true;

    void startAnew() {
      seconds.clear();
      notes.clear();
      parts = 0;
      strange = null;
    }

    _said.clear();
    await _order(StrapOrder.history);
    while (!until()) {
      switch (await _next(begun ? _pace.silence : _pace.begin)) {
        case null:
          if (!begun) return (parts: 0, ended: false);
          throw StrapProblem(StrapTrouble.lost, 'nothing for ${_pace.silence}');
        case StrapReply(done: false, pending: false, order: final order) when order == StrapOrder.history.number && all == 0:
          throw const StrapProblem(StrapTrouble.locked, 'refused');
        case BurstBegins():
          begun = true;
          startAnew();
        case final StrapSecond second:
          seconds.add(second);
          parts++;
        case final StrapNote note:
          notes.add(note);
          parts++;
        case UnknownRecord(:final layout):
          strange = layout;
        case OtherPart():
          parts++;
        case BurstEnds(parts: final sent, :final token):
          if (strange != null) throw StrapProblem(StrapTrouble.unreadable, 'layout $strange');
          // One it did not hear the answer to comes again, sometimes without its parts.
          final again = kept != null && const ListEquality<int>().equals(kept, token);
          if (!again && exact && parts < sent) {
            came.add(parts);
            if (came.length <= _triesOfBurst) {
              startAnew();
              await _order(StrapOrder.burst, burstAgain);
              continue;
            }
            if (parts == 0) throw const StrapProblem(StrapTrouble.lost, 'empty bursts');
            // As many every time: it is the number that is wrong, and not the way over the air.
            exact = came.toSet().length > 1;
          }
          await keep(seconds, notes);
          await _order(StrapOrder.burst, burstKept(token));
          kept = token;
          all += parts;
          came.clear();
          startAnew();
        case HistoryEnds():
          return (parts: all, ended: true);
        case StrapReply():
      }
    }
    return null;
  }
}
