/// The two switches that let the assistant read the time on the phone and the time coding.
library;

import 'dart:convert';

import 'package:baseline/api/schema.g.dart';
import 'package:baseline/domain/assistant.dart';
import 'package:baseline/i18n/texts.dart';
import 'package:baseline/widgets/inputs.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import 'support/app.dart';

AssistantState _state({bool enabled = true, AssistantAllow allow = defaultAllow}) => AssistantState(
  available: true,
  enabled: enabled,
  allow: allow,
  model: 'claude-test',
  spentUsd: 0.12,
  budgetUsd: 5,
  weekly: const AssistantWeekly(on: false, time: '08:00'),
);

Map<String, Object?> _answers(AssistantState state) => {
  'GET /api/v1/assistant': state.toJson(),
  'GET /api/v1/assistant/conversations': const ConversationList(items: []).toJson(),
  'GET /api/v1/assistant/summaries': const AssistantSummaries(day: null, week: null).toJson(),
  'GET /api/v1/assistant/weeks': const WeekList(items: []).toJson(),
};

void main() {
  setUpAll(prepare);

  testWidgets('the phone and coding have a switch each, off until asked for', (tester) async {
    final phone = await openAt(tester, '/assistant', _answers(_state(enabled: false)));
    expect(find.text(t('assistant.consent.title')), findsOneWidget);
    SwitchRow row(String part) => tester.widget<SwitchRow>(find.widgetWithText(SwitchRow, t('assistant.data.$part.name')));
    for (final part in ['screen', 'coding']) {
      expect(row(part).value, isFalse, reason: part);
      expect(find.text(t('assistant.data.$part.what')), findsOneWidget, reason: 'what is read is said next to the switch: $part');
    }
    expect(row('plan').value, isTrue, reason: 'the others stand as they did');

    final sent = <Object?>[];
    phone.server.answers['PUT /api/v1/assistant/settings'] = (http.Request request) {
      final body = jsonDecode(request.body) as Json;
      sent.add(body);
      return _state(allow: AssistantAllow.fromJson(body['allow'] as Json)).toJson();
    };
    // One of them asked for, the other left alone.
    await tap(tester, find.text(t('assistant.data.coding.name')));
    expect(row('coding').value, isTrue);
    expect(row('screen').value, isFalse);
    await tap(tester, find.text(t('assistant.consent.agree')));
    expect(sent, [
      {
        'enabled': true,
        'allow': {...defaultAllow.toJson(), 'coding': true},
      },
    ]);
    await close(tester, phone);
  });

  testWidgets('both can be switched on and off again in the settings of the assistant', (tester) async {
    final phone = await openAt(tester, '/assistant/settings', _answers(_state(allow: defaultAllow.copyWith(coding: true))));
    SwitchRow row(String part) => tester.widget<SwitchRow>(find.widgetWithText(SwitchRow, t('assistant.data.$part.name')));
    expect(row('coding').value, isTrue);
    expect(row('screen').value, isFalse);

    final sent = <Object?>[];
    phone.server.answers['PUT /api/v1/assistant/settings'] = (http.Request request) {
      final body = jsonDecode(request.body) as Json;
      sent.add(body['allow']);
      return _state(allow: AssistantAllow.fromJson(body['allow'] as Json)).toJson();
    };
    await tap(tester, find.text(t('assistant.data.screen.name')));
    await tap(tester, find.text(t('assistant.data.coding.name')));
    await tap(tester, find.text(t('common.save')));
    expect(sent, [
      {...defaultAllow.toJson(), 'screen': true, 'coding': false},
    ]);
    await close(tester, phone);
  });
}
