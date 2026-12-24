import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/providers.dart';
import '../../domain/dates.dart';
import '../../domain/habit_rules.dart';

/// An app of the phone a condition can be narrowed to: its id, and the name it is shown by.
typedef RuleApp = ({String id, String name});

/// The apps and the projects a condition of a rule can be narrowed to.
typedef RuleChoices = ({List<RuleApp> apps, List<String> projects});

const RuleChoices noRuleChoices = (apps: [], projects: []);

/// Those most in front on the days a rule is tried on. Watched only where a rule has something to
/// pick among, or names to say. They are a convenience: without an answer (no connection, or a
/// server from before it counted time) the lists are empty, and a rule is still made and said, with
/// the ids of apps in place of their names.
final ruleChoicesProvider = FutureProvider.autoDispose<RuleChoices>((ref) async {
  ref.watch(userIdProvider);
  final to = ref.read(sessionProvider).today();
  try {
    final report = await ref.watch(apiProvider).listTime(from: addDays(to, 1 - tryDays), to: to);
    return (apps: [for (final app in report.apps) (id: app.id, name: app.name)], projects: [for (final project in report.projects) project.name]);
  } on Object {
    return noRuleChoices;
  }
});

/// The names of apps by their ids, for a rule said in words.
Map<String, String> appNamesOf(RuleChoices choices) => {for (final app in choices.apps) app.id: app.name};
