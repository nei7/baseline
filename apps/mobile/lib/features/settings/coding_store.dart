import 'package:flutter/foundation.dart';

import '../../api/problem.dart';
import '../../api/schema.g.dart';
import '../../app/personal_store.dart';

final codingProvider = personalStore(CodingStore.new);

/// The link with WakaTime, which counts the time spent in an editor, as the server says it stands.
/// The person pastes a token of their own account; the server keeps it sealed, and nothing answers
/// with it again. Here it only passes through on its way there: it is never written to the phone,
/// and nothing of the link is. All of this lives in memory, and without a connection there is
/// nothing to show.
class CodingStore extends PersonalStore {
  CodingStore(super.ref);

  /// The link as the server last said it. null: it has not answered yet.
  CodingLink? link;

  /// Whether the server knows of WakaTime at all. One from before it has no such address: then
  /// nothing is said of it, and it is not asked again while this store lives. null until it has
  /// answered once.
  bool? known;

  /// Goes up when the days read from WakaTime may be others than before: a token was taken, days
  /// were read anew, or they were removed. Whoever shows those days asks for them again.
  int daysTurn = 0;

  /// Goes up with every change made here, so that an answer asked for before it is not kept.
  int _turn = 0;

  void _took(CodingLink answer, {required bool days}) {
    if (isGone) return;
    _turn++;
    link = answer;
    known = true;
    if (days) daysTurn++;
    changed();
  }

  /// How the link stands. What is there already stays on the screen while it is asked for anew.
  /// Resolves to whether it is there.
  Future<bool> load() async {
    if (known == false) return false;
    final asked = _turn;
    try {
      final answer = await api.getCodingLink();
      if (isGone) return false;
      known = true;
      if (asked == _turn) link = answer;
      changed();
      return true;
    } on Object catch (error) {
      if (isGone) return false;
      if (error case ApiProblem(status: 404)) {
        known = false;
        changed();
        return false;
      }
      debugPrint('The link with WakaTime could not be read: $error');
      return link != null;
    }
  }

  /// Links WakaTime with a token of the person, or replaces the one that is kept. The server asks
  /// WakaTime with the token first and keeps it only when that worked. A `problem` in the answer is
  /// about this token and not about the link: the token was not kept, and the link is as it was.
  Future<CodingLink> saveToken(String token) async {
    final answer = await api.putCodingLink(body: CodingLinkInput(token: token));
    if (answer.problem == null) _took(answer, days: true);
    return answer;
  }

  /// Has today and yesterday read now. Refused with `rate_limited` when it was asked for a moment ago.
  Future<CodingLink> refresh() async {
    final answer = await api.refreshCoding();
    _took(answer, days: true);
    return answer;
  }

  /// Has the token forgotten, and with [withDays] the days read with it as well.
  Future<void> unlink({required bool withDays}) async {
    final answer = await api.removeCodingLink(days: withDays ? 'true' : 'false');
    _took(answer, days: withDays);
  }
}
