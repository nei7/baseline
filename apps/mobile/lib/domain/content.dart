/// The content the app ships with: crisis lines, the habit library, guides and prompts. It is
/// exported from packages/shared/src/content, never edited here.
library;

import 'dart:convert';

import 'package:flutter/services.dart';

import '../api/schema.g.dart';
import 'dates.dart';
import 'habit_rules.dart';
import 'notices.dart';

class Source {
  const Source(this.citation, this.url);
  factory Source.fromJson(Json json) => Source(json['citation'] as String, json['url'] as String);
  final String citation;
  final String url;
}

List<T> _list<T>(Object? value, T Function(Json item) make) => [for (final item in value! as List) make(item as Json)];
String _pl(Object? value) => (value! as Json)['pl'] as String;
double? _double(Object? value) => (value as num?)?.toDouble();

class CrisisLine {
  const CrisisLine({required this.key, required this.phone, required this.phoneLabel, required this.url, required this.alwaysOn});
  factory CrisisLine.fromJson(Json json) => CrisisLine(
    key: json['key'] as String,
    phone: json['phone'] as String,
    phoneLabel: json['phoneLabel'] as String,
    url: json['url'] as String,
    alwaysOn: json['alwaysOn'] as bool,
  );
  final String key;
  final String phone;
  final String phoneLabel;
  final String url;
  final bool alwaysOn;
}

class Crisis {
  const Crisis({required this.emergencyNumber, required this.lines});
  factory Crisis.fromJson(Json json) => Crisis(emergencyNumber: json['emergencyNumber'] as String, lines: _list(json['lines'], CrisisLine.fromJson));
  final String emergencyNumber;
  final List<CrisisLine> lines;
}

class HabitTemplate {
  HabitTemplate.fromJson(Json json)
    : id = json['id'] as String,
      kind = HabitKind.of(json['kind']),
      area = Area.of(json['area']),
      topic = json['topic'] as String,
      unit = json['unit'] == null ? null : _pl(json['unit']),
      target = _double(json['target']),
      minimalTarget = _double(json['minimalTarget']),
      schedule = HabitSchedule.fromJson(json['schedule'] as Json),
      auto = json['auto'] == null ? null : HabitAuto.fromJson(json['auto'] as Json),
      name = _pl(json['name']),
      how = _pl(json['how']),
      why = _pl(json['why']),
      caveat = json['caveat'] == null ? null : _pl(json['caveat']),
      cueExample = json['cueExample'] == null ? null : _pl(json['cueExample']),
      minimalLabel = json['minimalLabel'] == null ? null : _pl(json['minimalLabel']),
      evidence = json['evidence'] as String,
      sources = _list(json['sources'], Source.fromJson);
  final String id;
  final HabitKind kind;
  final Area area;
  final String topic;
  final String? unit;
  final double? target;
  final double? minimalTarget;
  final HabitSchedule schedule;
  final HabitAuto? auto;
  final String name;
  final String how;
  final String why;
  final String? caveat;
  final String? cueExample;
  final String? minimalLabel;

  /// How strong the evidence is: A, B or C, as the library grades it.
  final String evidence;
  final List<Source> sources;
}

/// How an exercise is done: the drawings of where it starts and ends, and a few steps.
class ExerciseGuide {
  ExerciseGuide.fromJson(Json json)
    : pictures = [for (final name in json['pictures'] as List) 'assets/exercises/$name.webp'],
      steps = ((json['steps'] as Json)['pl'] as List).cast<String>();

  /// Assets: the start and the end, one for a hold, or none.
  final List<String> pictures;
  final List<String> steps;
}

/// Somebody who drew the exercises, or the licence of the drawings.
typedef Credit = ({String name, String url});

/// Where to look for a film: a search, opened by the person in the browser.
String exerciseFilmSearch(String name) => 'https://www.youtube.com/results?search_query=${Uri.encodeComponent('$name exercise technique')}';

const passwordMinLength = 10;

class JournalPrompt {
  JournalPrompt.fromJson(Json json) : key = json['key'] as String, label = _pl(json['label']), help = json['help'] == null ? null : _pl(json['help']);
  final String key;
  final String label;
  final String? help;
}

class JournalTemplate {
  JournalTemplate.fromJson(Json json)
    : kind = JournalKind.of(json['kind']),
      name = _pl(json['name']),
      lead = _pl(json['lead']),
      prompts = _list(json['prompts'], JournalPrompt.fromJson);
  final JournalKind kind;
  final String name;
  final String lead;
  final List<JournalPrompt> prompts;
}

/// What a reminder says. It is seen on a locked screen, so it holds nothing about the person.
class ReminderText {
  ReminderText.fromJson(Json json) : title = _pl(json['title']), body = _pl(json['body']), url = json['url'] as String;
  final String title;
  final String body;
  final String url;
}

class Content {
  Content.fromJson(Json json)
    : crisis = Crisis.fromJson(json['crisis'] as Json),
      habitsVerifiedOn = (json['habits'] as Json)['verifiedOn'] as String,
      habitTopics = ((json['habits'] as Json)['topics'] as List).cast<String>(),
      formationSources = _list((json['habits'] as Json)['formationSources'], Source.fromJson),
      habitLibrary = _list((json['habits'] as Json)['library'], HabitTemplate.fromJson),
      ruleTable = RuleTable.fromJson(
        json['habitRules'] as Json,
        journal: {for (final item in json['journal'] as List) (item as Json)['kind'] as String: _pl(item['name'])},
      ),
      exerciseGuides = ((json['exercises'] as Json)['guides'] as Json).map((key, value) => MapEntry(key, ExerciseGuide.fromJson(value as Json))),
      muscleSides = (json['muscleSides'] as Json).map((key, value) => MapEntry(Muscle.of(key), (value as List).cast<String>())),
      partSides = (json['partSides'] as Json).map((key, value) => MapEntry(MusclePart.of(key), (value as List).cast<String>())),
      exerciseDrawings = [
        for (final credit in [
          ...((json['exercises'] as Json)['drawings'] as Json)['authors'] as List,
          ((json['exercises'] as Json)['drawings'] as Json)['license'],
        ])
          (name: (credit as Json)['name'] as String, url: credit['url'] as String),
      ],
      journal = {for (final item in _list(json['journal'], JournalTemplate.fromJson)) item.kind: item},
      reminders = (json['reminders'] as Json).map((key, value) => MapEntry(key, ReminderText.fromJson(value as Json))),
      habitNamedBody = _pl((json['notices'] as Json)['habitNamedBody']),
      noticeButtons = {for (final action in NoticeAction.values) action: _pl(((json['notices'] as Json)['buttons'] as Json)[action.name])},
      sources = (json['sources'] as Json).map((key, value) => MapEntry(key, Source.fromJson(value as Json))),
      loadSources = _list(json['loadSources'], Source.fromJson),
      ownNightSources = _list(json['ownNightSources'], Source.fromJson),
      foodScoreEvidence = (json['foodScore'] as Json)['evidence'] as String,
      foodScoreSources = _list((json['foodScore'] as Json)['sources'], Source.fromJson),
      planScoreSources = _list((json['foodScore'] as Json)['planSources'], Source.fromJson),
      nutrientsInsideSources = _list(json['nutrientsInsideSources'], Source.fromJson),
      scoreSources = (json['scoreSources'] as Json).map((key, value) => MapEntry(key, _list(value, Source.fromJson))),
      nutrientUnits = (json['nutrientUnits'] as Json).cast<String, String>();

  static Future<Content> load([AssetBundle? bundle]) async =>
      Content.fromJson(jsonDecode(await (bundle ?? rootBundle).loadString('assets/content/content.json')) as Json);

  final Crisis crisis;
  final LocalDate habitsVerifiedOn;
  final List<String> habitTopics;
  final List<Source> formationSources;
  final List<HabitTemplate> habitLibrary;

  /// What a rule of a habit can be made of.
  final RuleTable ruleTable;

  /// By the key of the exercise in the catalogue (`sourceKey`).
  final Map<String, ExerciseGuide> exerciseGuides;

  /// From which sides of the body (`front`, `back`) a muscle is seen.
  final Map<Muscle, List<String>> muscleSides;

  /// The same for the parts of the muscles that have them.
  final Map<MusclePart, List<String>> partSides;

  /// Who drew the exercises, and at the end the licence.
  final List<Credit> exerciseDrawings;
  final Map<JournalKind, JournalTemplate> journal;
  final Map<String, ReminderText> reminders;

  /// Under the name of a habit, for a person who asked for names in notifications.
  final String habitNamedBody;

  /// What the buttons under a notification say.
  final Map<NoticeAction, String> noticeButtons;
  final Map<String, Source> sources;

  /// What stands behind the load, in the order the screen speaks of them.
  final List<Source> loadSources;

  /// What stands behind the nights this app works out by itself.
  final List<Source> ownNightSources;

  /// How strong the research behind the score of a food is, and where the score is from.
  final String foodScoreEvidence;
  final List<Source> foodScoreSources;

  /// Those of the score of a meal plan.
  final List<Source> planScoreSources;

  /// Where the vitamins of a dish are from and what cooking takes, in the order the screen speaks of them.
  final List<Source> nutrientsInsideSources;

  /// What stands behind each of the scores: `sleep`, `recovery`, `strain` and `stress`.
  final Map<String, List<Source>> scoreSources;
  final Map<String, String> nutrientUnits;

  Source source(String key) => sources[key]!;

  /// Several lists of sources as one, in their order, with nothing said twice.
  static List<Source> together(Iterable<Iterable<Source>> lists) {
    final seen = <String>{};
    return [
      for (final list in lists)
        for (final source in list)
          if (seen.add(source.url)) source,
    ];
  }
}
