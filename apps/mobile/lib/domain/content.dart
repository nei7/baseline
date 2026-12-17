/// The content the app ships with: questionnaires, crisis lines, the habit library, plans and
/// prompts. It is exported from packages/shared/src/content, never edited here.
library;

import 'dart:convert';

import 'package:flutter/services.dart';

import '../api/schema.g.dart';
import 'dates.dart';

class Source {
  const Source(this.citation, this.url);
  factory Source.fromJson(Json json) => Source(json['citation'] as String, json['url'] as String);
  final String citation;
  final String url;
}

List<T> _list<T>(Object? value, T Function(Json item) make) => [for (final item in value! as List) make(item as Json)];
List<String> _texts(Object? value) => (value! as List).cast<String>();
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
  const Crisis({required this.verifiedOn, required this.emergencyNumber, required this.lines});
  factory Crisis.fromJson(Json json) =>
      Crisis(verifiedOn: json['verifiedOn'] as String, emergencyNumber: json['emergencyNumber'] as String, lines: _list(json['lines'], CrisisLine.fromJson));
  final LocalDate verifiedOn;
  final String emergencyNumber;
  final List<CrisisLine> lines;
}

class SeverityBand {
  const SeverityBand(this.from, this.severity);
  factory SeverityBand.fromJson(Json json) => SeverityBand(json['from'] as int, Severity.of(json['severity']));
  final int from;
  final Severity severity;
}

/// PHQ-9 or GAD-7, in the official wording: other words would be another instrument.
class Questionnaire {
  Questionnaire.fromJson(Json json)
    : id = QuestionnaireId.of(json['id']),
      title = json['title'] as String,
      lead = json['lead'] as String,
      items = _texts(json['items']),
      selfHarmItem = json['selfHarmItem'] as int?,
      difficultyQuestion = (json['difficulty'] as Json?)?['question'] as String?,
      difficultyAnswers = json['difficulty'] == null ? const [] : _texts((json['difficulty'] as Json)['answers']),
      maxScore = json['maxScore'] as int,
      bands = _list(json['bands'], SeverityBand.fromJson),
      followUpFrom = json['followUpFrom'] as int,
      intervalDays = json['intervalDays'] as int,
      sources = _list(json['sources'], Source.fromJson);
  final QuestionnaireId id;
  final String title;
  final String lead;
  final List<String> items;
  final int? selfHarmItem;
  final String? difficultyQuestion;
  final List<String> difficultyAnswers;
  final int maxScore;
  final List<SeverityBand> bands;
  final int followUpFrom;
  final int intervalDays;
  final List<Source> sources;

  /// The day it is worth filling in again; null when it was never filled in (so: now).
  LocalDate? nextDue(LocalDate? lastDate) => lastDate == null ? null : addDays(lastDate, intervalDays);
  bool isDue(LocalDate? lastDate, LocalDate today) {
    final due = nextDue(lastDate);
    return due == null || due <= today;
  }
}

class HabitTemplate {
  HabitTemplate.fromJson(Json json)
    : id = json['id'] as String,
      kind = HabitKind.of(json['kind']),
      area = Area.of(json['area']),
      unit = json['unit'] == null ? null : _pl(json['unit']),
      target = _double(json['target']),
      minimalTarget = _double(json['minimalTarget']),
      schedule = HabitSchedule.fromJson(json['schedule'] as Json),
      auto = json['auto'] == null ? null : HabitAuto.fromJson(json['auto'] as Json),
      name = _pl(json['name']),
      why = _pl(json['why']),
      caveat = json['caveat'] == null ? null : _pl(json['caveat']),
      cueExample = json['cueExample'] == null ? null : _pl(json['cueExample']),
      minimalLabel = json['minimalLabel'] == null ? null : _pl(json['minimalLabel']),
      evidence = json['evidence'] as String,
      sources = _list(json['sources'], Source.fromJson);
  final String id;
  final HabitKind kind;
  final Area area;
  final String? unit;
  final double? target;
  final double? minimalTarget;
  final HabitSchedule schedule;
  final HabitAuto? auto;
  final String name;
  final String why;
  final String? caveat;
  final String? cueExample;
  final String? minimalLabel;

  /// How strong the evidence is: A, B or C, as the library grades it.
  final String evidence;
  final List<Source> sources;
}

class TemplateExercise {
  TemplateExercise.fromJson(Json json)
    : exercise = json['exercise'] as String,
      sets = json['sets'] as int,
      repMin = json['repMin'] as int,
      repMax = json['repMax'] as int,
      restSec = json['restSec'] as int,
      progression = ProgressionType.of(json['progression']),
      incrementKg = (json['incrementKg'] as num).toDouble();

  /// The key of the exercise in the catalogue (`sourceKey`).
  final String exercise;
  final int sets;
  final int repMin;
  final int repMax;
  final int restSec;
  final ProgressionType progression;
  final double incrementKg;
}

class TemplateDay {
  TemplateDay.fromJson(Json json)
    : name = _pl(json['name']),
      weekdays = (json['weekdays'] as List).cast<int>(),
      exercises = _list(json['exercises'], TemplateExercise.fromJson);
  final String name;
  final List<int> weekdays;
  final List<TemplateExercise> exercises;
}

class ProgramTemplate {
  ProgramTemplate.fromJson(Json json)
    : key = json['key'] as String,
      name = _pl(json['name']),
      summary = _pl(json['summary']),
      daysPerWeek = json['daysPerWeek'] as int,
      days = _list(json['days'], TemplateDay.fromJson);
  final String key;
  final String name;
  final String summary;
  final int daysPerWeek;
  final List<TemplateDay> days;
}

/// Reps left before failure the templates aim for.
const templateTargetRir = 2;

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
      frequencyAnswers = _texts((json['questionnaires'] as Json)['answers']),
      questionnaires = {for (final item in _list((json['questionnaires'] as Json)['items'], Questionnaire.fromJson)) item.id: item},
      habitsVerifiedOn = (json['habits'] as Json)['verifiedOn'] as String,
      formationSources = _list((json['habits'] as Json)['formationSources'], Source.fromJson),
      habitLibrary = _list((json['habits'] as Json)['library'], HabitTemplate.fromJson),
      programs = _list(json['programs'], ProgramTemplate.fromJson),
      journal = {for (final item in _list(json['journal'], JournalTemplate.fromJson)) item.kind: item},
      safetyPlanOrder = _texts((json['safetyPlan'] as Json)['order']),
      safetyPlanSource = Source.fromJson((json['safetyPlan'] as Json)['source'] as Json),
      reminders = (json['reminders'] as Json).map((key, value) => MapEntry(key, ReminderText.fromJson(value as Json))),
      sources = (json['sources'] as Json).map((key, value) => MapEntry(key, Source.fromJson(value as Json))),
      nutrientUnits = (json['nutrientUnits'] as Json).cast<String, String>();

  static Future<Content> load([AssetBundle? bundle]) async =>
      Content.fromJson(jsonDecode(await (bundle ?? rootBundle).loadString('assets/content/content.json')) as Json);

  final Crisis crisis;
  final List<String> frequencyAnswers;
  final Map<QuestionnaireId, Questionnaire> questionnaires;
  final LocalDate habitsVerifiedOn;
  final List<Source> formationSources;
  final List<HabitTemplate> habitLibrary;
  final List<ProgramTemplate> programs;
  final Map<JournalKind, JournalTemplate> journal;
  final List<String> safetyPlanOrder;
  final Source safetyPlanSource;
  final Map<String, ReminderText> reminders;
  final Map<String, Source> sources;
  final Map<String, String> nutrientUnits;

  Questionnaire questionnaire(QuestionnaireId id) => questionnaires[id]!;
  Source source(String key) => sources[key]!;
}
