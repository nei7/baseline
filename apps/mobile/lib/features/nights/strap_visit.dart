/// A visit to the strap, from connecting to the nights made of what it gave. The open app pays it
/// when somebody looks (StrapStore), and the closed one about every hour (syncWhileClosed).
library;

import '../../app/strap.dart';
import 'strap_diary.dart';
import 'strap_talk.dart';

/// Visits the strap the phone is paired with, and does nothing when there is none. Throws a
/// [StrapProblem] when it did not work out; what came before that is kept and worked out all the same.
///
/// [meet] is the address of one to be paired with, which takes the person: Android asks them.
/// [until] says when there is no more time; the rest then waits in the strap. [onNews] is called
/// when the strap or its nights have changed, and [onKept] with the moment up to which the seconds go.
/// [over] is a talk that is open already, because the pulse is being listened to: a strap has only one
/// at a time. It is not closed here.
Future<void> visitStrap(
  StrapRadio radio,
  StrapDiary diary, {
  String? meet,
  bool Function() until = _never,
  Future<void> Function()? onNews,
  void Function(DateTime upTo)? onKept,
  void Function(StrapTalk talk)? onOpen,
  StrapTalk? over,
  StrapPace pace = const StrapPace(),
}) async {
  final before = await diary.strap();
  final address = meet ?? before?.address;
  if (address == null) return;
  if (!await radio.allowed()) throw const StrapProblem(StrapTrouble.denied);
  final talk = over ?? await StrapTalk.open(radio, address, mayPair: meet != null, pace: pace);
  onOpen?.call(talk);
  try {
    final facts = await talk.facts();
    await talk.greet(DateTime.now);
    final same = before?.serial == facts.serial;
    if (meet != null && !same) await diary.forget();
    var visitedAt = same ? before!.visitedAt : null;
    // Up to then it has told all that it wrote down, and that stays so when this visit is cut short.
    var told = same && before!.emptied ? visitedAt : null;
    Future<void> note({bool emptied = false}) => diary.setStrap(
      PairedStrap(address: address, serial: facts.serial, firmware: facts.firmware, battery: facts.battery, visitedAt: visitedAt, emptied: emptied),
    );

    // Android may cut a visit short at any moment, and then it must not look like one that got everything.
    await note();
    if (meet != null) await onNews?.call();

    var upTo = await diary.reaches();
    var emptied = false;
    try {
      emptied = await talk.fetch((seconds, notes) async {
        final (before, now) = (upTo, await diary.keep(seconds, notes));
        visitedAt = DateTime.now();
        if (now == null) return;
        upTo = now;
        onKept?.call(now);
        // After days in a drawer there are many nights in it: they show up one by one.
        if (before == null || diary.dayOf(now) == diary.dayOf(before)) return;
        await diary.workOut(told: told);
        await onNews?.call();
      }, until: until);
      if (emptied) told = visitedAt = DateTime.now();
    } finally {
      await diary.workOut(told: told);
      await note(emptied: emptied);
      await onNews?.call();
    }
  } finally {
    if (over == null) await talk.close();
  }
}

bool _never() => false;
