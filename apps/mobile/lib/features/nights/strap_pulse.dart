import 'dart:async';
import 'dart:math';

import 'package:flutter/foundation.dart';

import '../../app/strap.dart';
import 'strap_talk.dart';

/// A pulse older than this is no longer the pulse now.
const _lasts = Duration(seconds: 5);

/// A strap out of reach is looked for again after a moment, and then after twice as long each time, up to this many moments.
const _longestWait = 32;

/// Listens to the pulse of the strap for as long as somebody trains with the screen on. A strap has
/// one connection at a time, so a visit goes over this one ([held]), and when a visit was there
/// first, the pulse is heard over its own ([joined]). Nothing of it is kept: the pulse of a workout
/// comes out of the memory of the strap, with the seconds nobody listened to.
class StrapPulse extends ValueNotifier<int?> {
  StrapPulse({required this.open, required this.visit, required this.pace}) : super(null);

  /// Connects to the strap. null when it is not there, or may not be.
  final Future<StrapTalk?> Function() open;

  /// The visit under way.
  final Future<void>? Function() visit;
  final StrapPace pace;

  Future<StrapTalk?>? _held;
  Future<void> _last = Future.value();
  Completer<void>? _rest;
  Timer? _fades;

  /// Goes up with every start and end, so that one who was told to stop does not go on for the next.
  int _turn = 0;
  bool _on = false;

  /// The connection held open here, when there is one.
  Future<StrapTalk?>? get held => _held;

  void start() {
    if (_on) return;
    _on = true;
    final turn = ++_turn;
    // The one before may still be saying goodbye to the strap.
    _last = _last.then((_) => _follow(turn));
  }

  /// Done when the strap is free.
  Future<void> stop() {
    _on = false;
    _turn++;
    _fades?.cancel();
    value = null;
    _wake();
    return _last;
  }

  void _wake() {
    if (_rest case final rest? when !rest.isCompleted) rest.complete();
  }

  Future<void> _follow(int turn) async {
    var moments = 1;
    while (_turn == turn) {
      if (visit() case final visit?) {
        await visit;
        continue;
      }
      final talk = await (_held = open());
      if (talk != null) {
        moments = 1;
        await _hear(talk, turn, own: true);
        await visit();
        await talk.close();
      }
      _held = null;
      if (_turn != turn) return;
      final rest = _rest = Completer<void>();
      await rest.future.timeout(pace.again * moments, onTimeout: () {});
      moments = min(moments * 2, _longestWait);
    }
  }

  /// A visit has opened a connection of its own. It introduces the app there itself, and a second
  /// time could stop the history on its way.
  void joined(StrapTalk talk) {
    if (_on) unawaited(_hear(talk, _turn, own: false));
  }

  /// Done when the connection has ended, or nobody wants to know any more. On a connection opened
  /// here ([own]) the app is introduced first: wherever the pulse is known to come, it was.
  Future<void> _hear(StrapTalk talk, int turn, {required bool own}) async {
    final over = _rest = Completer<void>();
    var (told, asked) = (false, false);
    final pulses = talk.pulses.listen((now) {
      told = true;
      if (_turn != turn) return;
      value = now;
      _fades?.cancel();
      _fades = Timer(_lasts, () => value = null);
    }, onDone: () => over.isCompleted ? null : over.complete());
    try {
      if (_turn == turn) await _listenToHeart(talk);
      if (_turn == turn && own) await talk.hello();
      while (_turn == turn && !over.isCompleted) {
        // The first time, and again whenever the strap has fallen silent by itself.
        if (!told) {
          asked = true;
          await talk.tellPulse(on: true);
        }
        told = false;
        await over.future.timeout(pace.silence, onTimeout: () {});
      }
    } on StrapProblem catch (problem) {
      debugPrint('The pulse cannot be heard: $problem');
    } finally {
      await pulses.cancel();
      if (asked) await _quiet(talk);
    }
  }

  /// The way every strap for the heart tells the pulse is only the second place it may come from: a
  /// 5.0 tells it among everything else it says. One that cannot be listened to there is as good.
  Future<void> _listenToHeart(StrapTalk talk) async {
    try {
      await talk.listenToHeart();
    } on StrapProblem catch (problem) {
      debugPrint('The pulse cannot be heard the standard way: $problem');
    }
  }

  /// Nobody needs the pulse any more, and telling it costs the strap its battery.
  Future<void> _quiet(StrapTalk talk) async {
    try {
      await talk.tellPulse(on: false);
    } on StrapProblem {
      // Out of reach: there is nobody to tell it to.
    }
  }

  @override
  void dispose() {
    unawaited(stop());
    super.dispose();
  }
}
