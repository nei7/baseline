import 'dart:async';

import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Why a strap could not be visited, or not to the end.
enum StrapTrouble {
  /// Android does not let the app use Bluetooth.
  denied,

  /// Bluetooth is switched off.
  off,

  /// No answer: too far, empty, or held by another phone or app.
  away,

  /// It does not want to pair, or has forgotten this phone.
  refused,

  /// It is there, and it is not a WHOOP 5.0.
  foreign,

  /// The connection broke.
  lost,

  /// Connected, and deaf to every question.
  silent,

  /// It answers and has a history, but does not give it out.
  locked,

  /// It writes the history down in a way this app does not know.
  unreadable,
}

class StrapProblem implements Exception {
  const StrapProblem(this.trouble, [this.details]);
  final StrapTrouble trouble;
  final Object? details;

  @override
  String toString() => 'StrapProblem(${trouble.name}${details == null ? '' : ': $details'})';
}

/// A strap within reach, or one this phone is already paired with.
typedef FoundStrap = ({String address, String name});

/// The characteristics the strap speaks on. The last one is the pulse at this moment, which any strap
/// for the heart tells the same way (Heart Rate Measurement of the Bluetooth SIG).
enum StrapVoice { replies, data, events, heart }

/// What it says about itself to anybody.
enum StrapFact { serial, firmware, battery }

/// The Bluetooth of this phone, as far as a strap needs it. What is said to the strap is worked out
/// in strap_talk.dart.
abstract interface class StrapRadio {
  /// Whether this phone can do it: it has Bluetooth, and an Android that lets an app look for a
  /// device without asking where the person is (from 12 on).
  Future<bool> available();

  /// Whether Android lets the app use it.
  Future<bool> allowed();

  /// Asks the person, through Android. False when they said no, now or before.
  Future<bool> ask();

  /// Asks the person to switch Bluetooth on, when it is off. False when they did not.
  Future<bool> switchOn();

  /// Opens the settings of the app in Android: after a second "no" only they can change it.
  Future<void> openSettings();

  /// Opens the Bluetooth settings, where a pairing that no longer works can be removed.
  Future<void> openPairings();

  /// The straps this phone is paired with and those that come into reach, for as long as somebody listens.
  Stream<FoundStrap> look();

  /// Connects to a strap. Throws a [StrapProblem]. Only one connection is there at a time: another
  /// one, also of the app without a screen, ends it.
  Future<StrapLink> connect(String address);
}

/// An open connection. Everything on it happens one thing after another, and throws a
/// [StrapProblem] when it does not work out.
abstract interface class StrapLink {
  /// Whether Android and the strap already know each other.
  bool get paired;

  /// Has them get to know each other. Android asks the person.
  Future<void> pair();

  /// Has the strap speak on a characteristic; what it says comes in [heard].
  Future<void> listen(StrapVoice voice);

  /// The pieces as they come. Ends when the connection does.
  Stream<(StrapVoice, Uint8List)> get heard;

  Future<Uint8List> read(StrapFact fact);

  /// Sends a frame; done when the strap has it.
  Future<void> send(Uint8List frame);

  Future<void> close();
}

/// StrapLink.kt
class PhoneStrap implements StrapRadio {
  PhoneStrap() {
    _channel.setMethodCallHandler((call) async {
      switch ((call.method, call.arguments)) {
        case ('found', {'address': final String address, 'name': final String name}):
          _found?.add((address: address, name: name));
        case ('heard', [final int link, final int voice, final Uint8List piece]) when link == _link?._id:
          _link!._heard.add((StrapVoice.values[voice], piece));
        case ('gone', final int link) when link == _link?._id:
          _link!._end();
      }
    });
  }

  static const _channel = MethodChannel('baseline/strap');
  static const _device = MethodChannel('baseline/device');
  StreamController<FoundStrap>? _found;
  _PhoneLink? _link;

  static Future<T> _ask<T>(String what, [Object? about]) async {
    try {
      return await _channel.invokeMethod<T>(what, about) as T;
    } on PlatformException catch (error) {
      throw StrapProblem(StrapTrouble.values.asNameMap()[error.code] ?? StrapTrouble.lost, error.message);
    }
  }

  @override
  Future<bool> available() => _ask('available');
  @override
  Future<bool> allowed() => _ask('allowed');
  @override
  Future<bool> ask() => _ask('ask');
  @override
  Future<bool> switchOn() => _ask('switchOn');
  @override
  Future<void> openSettings() => _device.invokeMethod<void>('appSettings');
  @override
  Future<void> openPairings() => _ask<void>('openPairings');

  @override
  Stream<FoundStrap> look() {
    late final StreamController<FoundStrap> found;
    found = StreamController(
      onListen: () async {
        _found = found;
        try {
          await _ask<void>('look');
        } on StrapProblem catch (problem) {
          if (!found.isClosed) found.addError(problem);
        }
      },
      onCancel: () async {
        if (_found != found) return;
        _found = null;
        await _ask<void>('stopLooking');
      },
    );
    return found.stream;
  }

  @override
  Future<StrapLink> connect(String address) async {
    final opened = await _ask<Map<Object?, Object?>>('connect', address);
    return _link = _PhoneLink(opened['link']! as int, paired: opened['paired']! as bool);
  }
}

class _PhoneLink implements StrapLink {
  _PhoneLink(this._id, {required this.paired});

  /// Tells this connection from one before it, whose last words may still be on their way.
  final int _id;
  final _heard = StreamController<(StrapVoice, Uint8List)>();

  @override
  bool paired;

  Future<T> _ask<T>(String what, [Object? about]) => PhoneStrap._ask(what, [_id, about]);

  @override
  Future<void> pair() async {
    await _ask<void>('pair');
    paired = true;
  }

  @override
  Future<void> listen(StrapVoice voice) => _ask<void>('listen', voice.index);
  @override
  Stream<(StrapVoice, Uint8List)> get heard => _heard.stream;
  @override
  Future<Uint8List> read(StrapFact fact) => _ask('read', fact.index);
  @override
  Future<void> send(Uint8List frame) => _ask<void>('send', frame);

  /// Nobody may be listening, and then a stream never finishes closing: there is nothing to wait for.
  void _end() => unawaited(_heard.close());

  @override
  Future<void> close() async {
    _end();
    try {
      await _ask<void>('close');
    } on StrapProblem {
      // It is closed already.
    }
  }
}

class NoStrap implements StrapRadio {
  const NoStrap();
  @override
  Future<bool> available() async => false;
  @override
  Future<bool> allowed() async => false;
  @override
  Future<bool> ask() async => false;
  @override
  Future<bool> switchOn() async => false;
  @override
  Future<void> openSettings() async {}
  @override
  Future<void> openPairings() async {}
  @override
  Stream<FoundStrap> look() => const Stream.empty();
  @override
  Future<StrapLink> connect(String address) async => throw const StrapProblem(StrapTrouble.away);
}

final strapRadioProvider = Provider<StrapRadio>((ref) => const NoStrap());
