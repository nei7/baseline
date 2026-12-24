/// The small rules of the card that links WakaTime: which words go with a reason, and which token is
/// worth sending. The same as `problemKey` and `refusalKey` of apps/web/app/utils/time-view.ts and as
/// CodingLinkInputSchema of packages/shared/src/schemas/coding.ts, compared with them case by case.
library;

/// Why WakaTime could not be read, as the server names it: CODING_PROBLEMS of the schema. It sends a
/// plain word, so a reason added later is one this app does not know yet.
const codingProblems = ['token', 'rights', 'busy', 'unreachable'];

/// Why WakaTime could not be read with the token that is kept, in words. A reason this app does not
/// know yet is still said, as something that went wrong.
String? problemKey(String? problem) {
  if (problem == null) return null;
  return codingProblems.contains(problem) ? 'coding.problems.$problem' : 'coding.problems.other';
}

/// Why a token that was just pasted was not kept, in words. The reasons are the same, but they are
/// said of that token and not of the link: the server keeps trying with a token it has, and with one
/// it did not take the person has to.
String? refusalKey(String? problem) {
  if (problem == null) return null;
  return codingProblems.contains(problem) ? 'coding.refused.$problem' : 'coding.refused.other';
}

/// How long a token may be, as the field holds it and as the server takes it.
const tokenMaxLength = 300;
const _tokenMinLength = 8;

/// The blanks at both ends, as the server cuts them off before it looks at a token.
final _edges = RegExp(r'^\s+|\s+$');
final _plain = RegExp(r'^[\x21-\x7e]+$');

/// A token as it is sent: what was typed or pasted, without the blanks around it. null for one the
/// server would not even try, which is not sent: too short, too long, or with a space or a letter
/// that is not plain in it.
String? codingToken(String typed) {
  final token = typed.replaceAll(_edges, '');
  return token.length >= _tokenMinLength && token.length <= tokenMaxLength && _plain.hasMatch(token) ? token : null;
}
