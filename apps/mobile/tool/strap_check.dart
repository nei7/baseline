/// A look at what the strap of this phone really says, for whoever works on the app: the pulse at
/// this moment, and how far its counter of steps goes while somebody walks a number of them they
/// count themselves. Built with `pnpm mobile:strap-check`, signed like the app and put in its place
/// for as long as it takes, so it finds the strap that is paired and loses nothing: what it fetches
/// is kept where the app keeps it.
library;

import 'dart:async';
import 'dart:math';
import 'dart:typed_data';

import 'package:baseline/app/providers.dart';
import 'package:baseline/app/session.dart';
import 'package:baseline/app/strap.dart';
import 'package:baseline/domain/dates.dart';
import 'package:baseline/domain/strap_frames.dart';
import 'package:baseline/features/nights/strap_diary.dart';
import 'package:baseline/features/nights/strap_talk.dart';
import 'package:baseline/main.dart';
import 'package:baseline/offline/local_db.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:http/http.dart' as http;

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final overrides = await prepared(http.Client(), KeystoreSecrets(), LocalDb('baseline-device.db'), strap: PhoneStrap());
  runApp(
    ProviderScope(
      overrides: overrides,
      child: const MaterialApp(home: _Check()),
    ),
  );
}

class _Check extends ConsumerStatefulWidget {
  const _Check();

  @override
  ConsumerState<_Check> createState() => _CheckState();
}

class _CheckState extends ConsumerState<_Check> {
  final _lines = <String>[];
  StrapTalk? _talk;
  int? _pulse;
  int _heard = 0;
  final _frames = _Frames();
  DateTime? _from;
  bool _busy = false;

  void _say(String line) => setState(() => _lines.insert(0, '${DateTime.now().toIso8601String().substring(11, 19)}  $line'));

  Future<void> _attempt(Future<void> Function() action) async {
    setState(() => _busy = true);
    try {
      await action();
    } on Object catch (error) {
      _say('Nie wyszło: $error');
    }
    if (mounted) setState(() => _busy = false);
  }

  StrapDiary get _diary => StrapDiary(ref.read(localDbProvider), zoneNamed(ref.read(sessionProvider).timeZone));

  Future<void> _connect() => _attempt(() async {
    final strap = await _diary.strap();
    if (strap == null) return _say('Ten telefon nie ma sparowanej opaski.');
    final talk = _talk = await StrapTalk.open(_Overheard(ref.read(strapRadioProvider), _frames), strap.address, mayPair: false);
    talk.pulses.listen(
      (pulse) => setState(() {
        _pulse = pulse;
        _heard++;
      }),
      onDone: () => _say('Połączenie się skończyło.'),
    );
    await talk.greet(DateTime.now);
    try {
      await talk.listenToHeart();
    } on StrapProblem catch (problem) {
      _say('Standardowego tętna (2A37) nie da się słuchać: $problem');
    }
    _frames.clear();
    _say('Połączono z ${strap.name}, wersja ${strap.firmware}. Słucham minutę bez polecenia.');
    await _listen('Bez polecenia');
    await talk.tellPulse(on: true);
    _say('Polecenie wysłane. Słucham minutę: poruszaj ręką albo pochodź.');
    await _listen('Z poleceniem', asked: true);
    _say('Gotowe. Tętno zostaje włączone, możesz iść i liczyć kroki.');
  });

  /// A minute of what the strap says. [asked]: for its pulse, so there is an answer to it to show.
  Future<void> _listen(String how, {bool asked = false}) async {
    final before = _heard;
    await Future<void>.delayed(const Duration(minutes: 1));
    final _Frames(:kinds, :answers, :tells, :unread) = _frames;
    _say('$how: ${_heard - before} odczytów tętna. Ramki: ${kinds.isEmpty ? 'żadne' : kinds.entries.map((kind) => '${kind.key} × ${kind.value}').join(', ')}.');
    if (asked) {
      _say('Odpowiedź na polecenie 3: ${answers.isEmpty ? 'brak' : answers.map(_resultInWords).join(', ')}.');
      _say('Zdarzenie 33 (tętno włączone): ${tells ? 'przyszło' : 'nie przyszło'}.');
    }
    for (final MapEntry(key: kind, value: frames) in unread.entries) {
      for (final frame in frames) {
        _say('Nieznana ramka $kind, długość ${frame.length}: ${_hex(frame)}');
      }
    }
    _frames.clear();
  }

  /// Fetches all there is, keeps it, and counts the steps made since [from].
  Future<void> _count(DateTime from) => _attempt(() async {
    final (start, seconds) = (from.millisecondsSinceEpoch ~/ 1000, <int, StrapSecond>{});
    // The strap writes a page at a time: the last seconds may not be there yet.
    await Future<void>.delayed(const Duration(seconds: 20));
    final all = await _talk!.fetch((burst, notes) async {
      await _diary.keep(burst, notes);
      for (final second in burst) {
        if (second.at >= start) seconds[second.at] = second;
      }
    }, until: () => false);
    final counted = [...seconds.values.where((second) => second.steps != null)]..sort((a, b) => a.at.compareTo(b.at));
    var (every, gait) = (0, 0);
    for (var index = 1; index < counted.length; index++) {
      final more = (counted[index].steps! - counted[index - 1].steps!) & 0xffff;
      if (more > 4 * (counted[index].at - counted[index - 1].at)) continue;
      every += more;
      if (counted[index].gait != Gait.unknown) gait += more;
    }
    _say('Sekund: ${seconds.length}, z licznikiem: ${counted.length}, pobrano ${all ? 'wszystko' : 'nie wszystko'}.');
    _say('Kroki: wszystkie przyrosty $every, tylko chód i bieg $gait.');
    final pulses = [
      for (final second in seconds.values)
        if (second.heart > 0) second.heart,
    ];
    _say(
      pulses.isEmpty
          ? 'W pamięci opaski nie ma z tego czasu tętna.'
          : 'Tętno w pamięci opaski: ${pulses.length} s, od ${pulses.reduce(min)} do ${pulses.reduce(max)}.',
    );
    _say('Kończy się na ${counted.isEmpty ? '—' : DateTime.fromMillisecondsSinceEpoch(counted.last.at * 1000)}.');
  });

  @override
  Widget build(BuildContext context) {
    final from = _from;
    return Scaffold(
      appBar: AppBar(title: const Text('Sprawdzenie opaski')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text(_pulse == null ? '—' : '$_pulse', style: const TextStyle(fontSize: 72), textAlign: TextAlign.center),
          Text('Tętno teraz, odczytów: $_heard', textAlign: TextAlign.center),
          const SizedBox(height: 16),
          FilledButton(onPressed: _busy ? null : _connect, child: const Text('1. Połącz')),
          FilledButton(
            onPressed: _busy || _talk == null
                ? null
                : () {
                    _from = DateTime.now();
                    _say('Teraz idź i licz kroki, na przykład 500.');
                  },
            child: const Text('2. Zaczynam iść'),
          ),
          FilledButton(onPressed: _busy || from == null ? null : () => _count(from), child: const Text('3. Koniec, policz')),
          if (_busy) const Padding(padding: EdgeInsets.all(16), child: LinearProgressIndicator()),
          const SizedBox(height: 16),
          for (final line in _lines) SelectableText(line),
        ],
      ),
    );
  }
}

String _resultInWords(int result) => switch (result) {
  0 => '0 (błąd)',
  1 => '1 (przyjęte)',
  2 => '2 (w toku)',
  3 => '3 (nieobsługiwane)',
  _ => '$result (nieznany wynik)',
};

/// Of each kind the app cannot read, so many frames are shown, and so many bytes of each.
const _examples = 3;
const _shownBytes = 40;

String _hex(Uint8List frame) =>
    [for (final byte in frame.take(_shownBytes)) byte.toRadixString(16).padLeft(2, '0'), if (frame.length > _shownBytes) '…'].join(' ');

/// A frame of this kind says what happened to the strap, by a number in two bytes. By this one: it
/// tells the pulse from now on.
const _event = 48;
const _pulseOn = 33;

/// What the strap sent since this was last cleared, also what the app has no use for: if the pulse
/// does not come where it is expected, this says where else to look. Nothing of it is stored.
class _Frames {
  /// How many came of each kind, on each characteristic.
  final kinds = <String, int>{};

  /// The results in its answers to being asked for the pulse.
  final answers = <int>[];

  /// Whether it said, with event 33, that it tells the pulse from now on.
  bool tells = false;

  /// The first frames of each kind the app has no reader for.
  final unread = <String, List<Uint8List>>{};

  void clear() {
    kinds.clear();
    answers.clear();
    tells = false;
    unread.clear();
  }

  void take(StrapVoice voice, Uint8List content) {
    final kind = '${voice.name} ${content.first}';
    kinds.update(kind, (times) => times + 1, ifAbsent: () => 1);
    final said = StrapMessage.read(content);
    if (said is StrapReply && said.order == StrapOrder.pulse.number) answers.add(content[4]);
    if (content.first == _event && content.length >= 4 && ByteData.sublistView(content).getUint16(2, Endian.little) == _pulseOn) tells = true;
    if (said != null || LivePulse.read(content) != null) return;
    final examples = unread.putIfAbsent(kind, () => []);
    if (examples.length < _examples) examples.add(content);
  }
}

/// The Bluetooth of the phone, with every frame of the strap shown to [_Frames] on its way to the app.
class _Overheard implements StrapRadio {
  _Overheard(this._radio, this._frames);
  final StrapRadio _radio;
  final _Frames _frames;

  @override
  Future<StrapLink> connect(String address) async => _OverheardLink(await _radio.connect(address), _frames);
  @override
  Future<bool> available() => _radio.available();
  @override
  Future<bool> allowed() => _radio.allowed();
  @override
  Future<bool> ask() => _radio.ask();
  @override
  Future<bool> switchOn() => _radio.switchOn();
  @override
  Future<void> openSettings() => _radio.openSettings();
  @override
  Future<void> openPairings() => _radio.openPairings();
  @override
  Stream<FoundStrap> look() => _radio.look();
}

class _OverheardLink implements StrapLink {
  _OverheardLink(this._link, this._frames);
  final StrapLink _link;
  final _Frames _frames;
  final _readers = {for (final voice in StrapVoice.values) voice: FrameReader()};

  @override
  late final Stream<(StrapVoice, Uint8List)> heard = _link.heard.map((heard) {
    final (voice, piece) = heard;
    if (voice != StrapVoice.heart) {
      for (final content in _readers[voice]!.take(piece)) {
        _frames.take(voice, content);
      }
    }
    return heard;
  });

  @override
  bool get paired => _link.paired;
  @override
  Future<void> pair() => _link.pair();
  @override
  Future<void> listen(StrapVoice voice) => _link.listen(voice);
  @override
  Future<Uint8List> read(StrapFact fact) => _link.read(fact);
  @override
  Future<void> send(Uint8List frame) => _link.send(frame);
  @override
  Future<void> close() => _link.close();
}
