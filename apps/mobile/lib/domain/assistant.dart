/// The one thing that never waits for the assistant. The same as packages/shared/src/domain/assistant.ts.
library;

import '../api/schema.g.dart';
import 'basics.dart';

/// Where the switches stand on the screen that asks: mood, the journal and what the devices of the
/// person measured wait for a decision of their own.
const defaultAllow = AssistantAllow(
  plan: true,
  habits: true,
  training: true,
  nutrition: true,
  shopping: true,
  mood: false,
  journal: false,
  body: false,
  screen: false,
  coding: false,
);

extension AllowSent on AssistantAllow {
  /// As it is sent: with every switch this app shows. One left out would stay as the server has it,
  /// which is meant for an app that does not know the switch.
  AssistantAllowInput get sent => AssistantAllowInput(
    plan: plan,
    habits: habits,
    training: training,
    nutrition: nutrition,
    shopping: shopping,
    mood: mood,
    journal: journal,
    body: body,
    screen: screen,
    coding: coding,
  );
}

final _spaces = RegExp(r'\s+');

/// Written without Polish letters: the text is compared the same way.
final _selfHarm = [
  r'samob[oa]j',
  r'\bzabi(c|je|lbym|labym) sie\b|\bsie (zabic|zabije)\b',
  r'\bnie chce (mi sie )?(juz )?(dluzej )?(juz )?zyc\b|\bnie chce mi sie (juz )?zyc\b',
  r'\bodebra(c|lbym|labym) sobie zycie\b|\bodbiore sobie zycie\b',
  r'\bskoncz(yc|e) ze soba\b',
  r'\btarg(nac|ne) sie na (swoje )?zycie\b',
  r'\bchce umrzec\b|\bchcial(a)?bym (juz )?umrzec\b|\bwol(e|albym|alabym) (juz )?(umrzec|nie zyc)\b',
  r'okalecz',
  r'\b(potne|pociac|ciac|tne) sie\b|\bsie (potne|pociac|ciac)\b',
  r'\blepiej (by )?(im |wam |wszystkim )?(by )?(bylo )?(by )?beze mnie\b',
  r'\bsuicid|\bkill myself\b|\bend my life\b|\bself.?harm',
].map(RegExp.new).toList();

/// Whether a text speaks of death by one's own hand or of hurting oneself. A coarse net of words
/// that decides one thing only: that the numbers to call are shown at once.
bool mentionsSelfHarm(String text) {
  final words = plainText(text).replaceAll(_spaces, ' ');
  return _selfHarm.any((pattern) => pattern.hasMatch(words));
}
