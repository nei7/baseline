import 'dart:convert';

import 'package:baseline/api/schema.g.dart';
import 'package:baseline/features/assistant/event_stream.dart';
import 'package:baseline/i18n/texts.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import 'support/app.dart';

const _stamp = '2026-12-17T18:00:00.000Z';
// What the devices measured is on already, switched on in a browser: the phone must not take it back.
const _allow = AssistantAllow(
  plan: true,
  habits: true,
  training: true,
  nutrition: true,
  shopping: true,
  mood: false,
  journal: false,
  body: true,
  screen: false,
  coding: false,
);

AssistantState _state({bool enabled = true}) => AssistantState(
  available: true,
  enabled: enabled,
  allow: _allow,
  model: 'claude-test',
  spentUsd: 0.12,
  budgetUsd: 5,
  weekly: const AssistantWeekly(on: false, time: '08:00'),
);

String _events(List<AssistantEvent> events) => [': ping\n\n', for (final event in events) 'data: ${jsonEncode(event.toJson())}\n\n'].join();

final _walk = AssistantAction(
  id: 'action',
  proposal: const AssistantProposalPlan(
    items: [
      PlannerItemInput(
        kind: PlannerKind.task,
        title: 'Spacer po obiedzie',
        notes: '',
        date: '2026-12-18',
        time: '13:00',
        durationMin: 20,
        priority: Priority.normal,
        energy: null,
        repeat: null,
        doneDate: null,
        activity: null,
      ),
    ],
  ),
  status: ActionStatus.pending,
  createdAt: _stamp,
  decidedAt: null,
);

AssistantMessage _answer(String text, {List<AssistantAction> actions = const []}) =>
    AssistantMessage(id: 'answer', role: MessageRole.assistant, text: text, actions: actions, crisis: false, stopped: null, createdAt: _stamp);

Map<String, Object?> _answers({bool enabled = true, Object? reply}) => {
  'GET /api/v1/assistant': _state(enabled: enabled).toJson(),
  'GET /api/v1/assistant/conversations': const ConversationList(items: []).toJson(),
  'GET /api/v1/assistant/summaries': const AssistantSummaries(day: null, week: null).toJson(),
  'GET /api/v1/assistant/weeks': const WeekList(items: []).toJson(),
  'POST /api/v1/assistant/conversations/*': ?reply,
};

void main() {
  setUpAll(prepare);

  group('events', () {
    Future<List<String>> read(List<String> chunks) => readEvents(Stream.fromIterable(chunks)).toList();

    test('an event is given out once it is whole, however the parts came', () async {
      expect(await read(['data: {"a"', ':1}\n', '\n: ping\n\ndata: two\r\n\r\ndata: thr', 'ee\n\n']), ['{"a":1}', 'two', 'three']);
    });

    test('the lines of one event are joined, and a last one without its empty line still counts', () async {
      expect(await read(['data: one\ndata:two\n\ndata: last']), ['one\ntwo', 'last']);
    });
  });

  testWidgets('the assistant asks first, and only what was allowed goes', (tester) async {
    final phone = await openAt(tester, '/assistant', _answers(enabled: false));
    expect(find.byTooltip(t('nav.assistant')), findsOneWidget, reason: 'the server has a model');
    expect(find.text(t('assistant.consent.title')), findsOneWidget);
    expect(find.text(t('assistant.data.body.name')), findsOneWidget, reason: 'every part has its switch');
    phone.server.answers['PUT /api/v1/assistant/settings'] = (http.Request request) {
      expect(jsonDecode(request.body), {
        'enabled': true,
        'allow': {..._allow.toJson(), 'mood': true},
      });
      return _state().toJson();
    };
    await tap(tester, find.text(t('assistant.data.mood.name')));
    await tap(tester, find.text(t('assistant.consent.agree')));
    expect(find.text(t('assistant.composer.first')), findsOneWidget);
    await close(tester, phone);
  });

  testWidgets('an answer is written as it comes, and a proposal waits for a yes', (tester) async {
    final reply = _events([
      const AssistantEventTool(name: 'get_plan'),
      const AssistantEventText(text: 'Jutro masz luźne '),
      const AssistantEventText(text: 'popołudnie.'),
      AssistantEventAction(action: _walk),
      AssistantEventDone(message: _answer('Jutro masz luźne popołudnie.', actions: [_walk])),
    ]);
    final phone = await openAt(tester, '/assistant', _answers(reply: (http.Request _) => http.Response.bytes(utf8.encode(reply), 200)));
    phone.server.answers['GET /api/v1/assistant/conversations/*'] = (http.Request request) => ConversationView(
      conversation: Conversation(id: request.url.pathSegments.last, title: 'Plan na jutro', open: true, createdAt: _stamp, lastMessageAt: _stamp),
      // What the server keeps: the question and the answer.
      messages: [
        AssistantMessage(
          id: 'question',
          role: MessageRole.user,
          text: t('assistant.ideas.day'),
          actions: const [],
          crisis: false,
          stopped: null,
          createdAt: _stamp,
        ),
        _answer('Jutro masz luźne popołudnie.', actions: [_walk]),
      ],
      running: false,
    ).toJson();
    await tap(tester, find.text(t('assistant.ideas.day')));
    expect(find.text(t('assistant.ideas.day')), findsOneWidget, reason: 'the question');
    expect(find.text('Jutro masz luźne popołudnie.'), findsOneWidget);
    expect(find.textContaining('13:00–13:20'), findsOneWidget);

    phone.server.answers['PUT /api/v1/assistant/actions/action/decision'] = (http.Request request) {
      expect(jsonDecode(request.body)['accept'], isTrue);
      return _walk.copyWith(status: ActionStatus.accepted, decidedAt: _stamp).toJson();
    };
    await tap(tester, find.text(t('assistant.action.accept')));
    expect(find.text(t('assistant.action.accepted')), findsOneWidget);
    expect(phone.server.log, contains('GET /api/v1/planner/items'), reason: 'the plan shows what was added');

    phone.server.answers['GET /api/v1/assistant/conversations'] = ConversationList(
      items: [Conversation(id: 'talk', title: 'Plan na jutro', open: true, createdAt: _stamp, lastMessageAt: _stamp)],
    ).toJson();
    await tap(tester, find.byTooltip(t('common.back')));
    expect(find.text('Plan na jutro'), findsOneWidget, reason: 'back on the front page, the new conversation is listed');
    await close(tester, phone);
  });

  testWidgets('a training plan, an exercise and a recipe are shown in full before a yes', (tester) async {
    AssistantAction action(String id, AssistantProposal proposal) =>
        AssistantAction(id: id, proposal: proposal, status: ActionStatus.pending, createdAt: _stamp, decidedAt: null);
    final actions = [
      action(
        'program',
        const AssistantProposalProgram(
          program: ProposedProgram(
            name: 'Dwa dni w domu',
            note: null,
            days: [
              ProposedProgramDay(
                name: 'Dzień A',
                weekdays: [5, 2],
                exercises: [
                  ProposedProgramExercise(
                    exerciseId: 'squat',
                    name: 'Przysiad goblet',
                    tracking: Tracking.weightReps,
                    supersetGroup: null,
                    note: null,
                    sets: 3,
                    repMin: 8,
                    repMax: 12,
                    targetRir: 2,
                    restSec: 120,
                    progression: Progression(type: ProgressionType.double_, incrementKg: 2.5),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
      action(
        'exercise',
        const AssistantProposalExercise(
          exercise: ExerciseInput(
            name: 'Przysiad z plecakiem',
            equipment: Equipment.other,
            tracking: Tracking.weightReps,
            primaryMuscles: [Muscle.quadriceps],
            secondaryMuscles: [Muscle.glutes],
          ),
        ),
      ),
      action(
        'recipe',
        const AssistantProposalRecipe(
          recipe: ProposedRecipe(
            name: 'Ryż po treningu',
            ingredients: [ProposedIngredient(foodId: 'rice', name: 'Ryż biały, gotowany', grams: 400, measure: null)],
            steps: [RecipeStep(text: 'Podgrzej ryż.', timerMin: 5)],
            minutes: 10,
            servings: 2,
            portion: ProposedPortion(kcal: 260, proteinG: 5, fatG: 1, carbsG: 56),
          ),
        ),
      ),
    ];
    final reply = _events([AssistantEventDone(message: _answer('Na kartach.', actions: actions))]);
    final phone = await openAt(tester, '/assistant', _answers(reply: (http.Request _) => http.Response.bytes(utf8.encode(reply), 200)));
    phone.server.answers['GET /api/v1/assistant/conversations/*'] = (http.Request request) => ConversationView(
      conversation: Conversation(id: request.url.pathSegments.last, title: 'Plan', open: true, createdAt: _stamp, lastMessageAt: _stamp),
      messages: [_answer('Na kartach.', actions: actions)],
      running: false,
    ).toJson();
    await tap(tester, find.text(t('assistant.ideas.day')));
    Future<void> sees(Finder finder) async {
      await tester.scrollUntilVisible(finder, 150, scrollable: find.byType(Scrollable).first);
      expect(finder, findsOneWidget);
    }

    await sees(find.text('Dzień A · wt., pt.'));
    await sees(find.text('3 × 8–12 · przerwa 2:00 · +2,5 kg'));
    await sees(find.text('Przysiad z plecakiem'));
    await sees(find.text('Pomocniczo: Pośladki'));
    await sees(find.text('10 min · 2 porcje'));
    await sees(find.text('1. Podgrzej ryż.'));
    await close(tester, phone);
  });

  testWidgets('words of danger bring the numbers at once, whatever the model does', (tester) async {
    // The model never answers here.
    final phone = await openAt(tester, '/assistant', _answers(reply: (http.Request _) => http.Response('', 503)));
    await tester.enterText(find.byType(TextField), 'Nie chcę już żyć');
    await tester.pump();
    await tap(tester, find.byTooltip(t('assistant.composer.send')));
    expect(find.text(t('assistant.crisis.title')), findsOneWidget);
    expect(find.text(t('help.lines.${content.crisis.lines.first.key}.name')), findsOneWidget);
    await close(tester, phone);
  });
}
