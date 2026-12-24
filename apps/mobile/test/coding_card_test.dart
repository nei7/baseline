/// The card in the settings that links WakaTime. The server here is made of answers the test writes
/// down: the real WakaTime is never asked.
library;

import 'dart:convert';

import 'package:baseline/api/schema.g.dart';
import 'package:baseline/app/providers.dart';
import 'package:baseline/app/reloading.dart';
import 'package:baseline/app/router.dart';
import 'package:baseline/domain/coding_view.dart';
import 'package:baseline/domain/dates.dart';
import 'package:baseline/features/settings/coding_card.dart';
import 'package:baseline/features/settings/coding_store.dart';
import 'package:baseline/i18n/day_names.dart';
import 'package:baseline/i18n/texts.dart';
import 'package:baseline/offline/local_db.dart';
import 'package:baseline/widgets/basics.dart';
import 'package:baseline/widgets/inputs.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import 'support/app.dart';
import 'support/fake_server.dart';

/// Made up, like everything the server here says.
const _token = 'waka_tok_0123456789abcdef';
const _link = '/api/v1/coding/link';
const _zone = 'Europe/Warsaw';

const _never = CodingLink(linked: false, hours: false, problem: null, lastAt: null, days: 0, firstDay: null, lastDay: null);

CodingLink _linked({bool hours = true, String? problem, String? lastAt, int days = 0, String? firstDay, String? lastDay}) =>
    CodingLink(linked: true, hours: hours, problem: problem, lastAt: lastAt, days: days, firstDay: firstDay, lastDay: lastDay);

Finder _onCard(Finder what) => find.descendant(of: find.byType(CodingCard), matching: what);
Finder _inWindow(Finder what) => find.descendant(of: find.byType(BottomSheet), matching: what);
Finder _field() => _inWindow(find.byType(TextField));
Btn _button(WidgetTester tester, String label) => tester.widget<Btn>(_inWindow(find.widgetWithText(Btn, label)));

/// A day as the card says it: with its year when that is not this one.
String _day(LocalDate date, LocalDate today) => date.substring(0, 4) == today.substring(0, 4) ? dayMonth(date) : dayMonthYear(date);

/// What was asked of the link, in order: `GET`, `PUT`, `DELETE days=true`, `POST refresh`.
List<String> _asked(Phone phone) => [
  for (final request in phone.server.requests)
    if (request.url.path.startsWith('/api/v1/coding'))
      [request.method, if (request.url.path.endsWith('/refresh')) 'refresh', if (request.url.hasQuery) request.url.query].join(' '),
];

/// Even a tall phone does not hold all the settings: the card is brought onto the screen.
Future<void> _reach(WidgetTester tester) async {
  await tester.ensureVisible(find.byType(CodingCard));
  await settle(tester);
}

/// The settings of a phone whose server says [link] of WakaTime.
Future<Phone> _open(WidgetTester tester, CodingLink link) async {
  final phone = await openAt(tester, '/settings', {'GET $_link': link.toJson()});
  await _reach(tester);
  return phone;
}

void main() {
  setUpAll(prepare);

  test('every reason has its words, said of the link and said of a token, and so has one this app does not know', () {
    for (final problem in [...codingProblems, 'later']) {
      expect(texts.has(problemKey(problem)!), isTrue, reason: problem);
      expect(texts.has(refusalKey(problem)!), isTrue, reason: problem);
    }
    expect(problemKey('later'), 'coding.problems.other');
    expect(refusalKey('later'), 'coding.refused.other');
    expect(problemKey(null), isNull);
    expect(refusalKey(null), isNull);
  });

  test('a token is sent without the blanks around it, and one the server would not try is not sent', () {
    expect(codingToken('  $_token\n'), _token);
    for (final typed in ['', '       ', 'short', 'waka tok 0123456789', 'waka_tok_zażółć', 'x' * 301]) {
      expect(codingToken(typed), isNull, reason: typed);
    }
    expect(codingToken('x' * tokenMaxLength), hasLength(tokenMaxLength));
  });

  testWidgets('a server from before WakaTime has no such card at all, and is asked about it once', (tester) async {
    final phone = await openAt(tester, '/settings', const {});
    expect(find.byType(CodingCard), findsOneWidget, reason: 'it has its place among the settings');
    expect(find.text(t('coding.title')), findsNothing);
    expect(find.text(t('coding.failed')), findsNothing);
    expect(_asked(phone), ['GET']);

    phone.container.read(resumedProvider.notifier).state++;
    await settle(tester);
    await tester.pump(lookAgain);
    await settle(tester);
    expect(_asked(phone), ['GET'], reason: 'an older server does not learn of it while the app is open');
    expect(find.text(t('coding.title')), findsNothing);
    await close(tester, phone);
  });

  testWidgets('somebody who never linked it is told what it is, and nothing of a state', (tester) async {
    final phone = await _open(tester, _never);
    expect(_onCard(find.text(t('coding.title'))), findsOneWidget);
    expect(_onCard(find.text('${t('coding.lead')} ${t('coding.sealed')}')), findsOneWidget);
    expect(_onCard(find.text(t('coding.link.open'))), findsOneWidget);
    for (final key in ['coding.state.off', 'coding.state.noDays', 'coding.refresh.label', 'coding.link.change', 'coding.unlink.open', 'coding.forget.open']) {
      expect(find.text(t(key)), findsNothing, reason: key);
    }

    // Nothing is read on without a link, so nothing is asked again while the card is only looked at.
    await tester.pump(lookAgain);
    await settle(tester);
    expect(_asked(phone), ['GET']);
    // Back in the app, it is: the link may have been made in a browser meanwhile.
    phone.server.answers['GET $_link'] = _linked().toJson();
    phone.container.read(resumedProvider.notifier).state++;
    await settle(tester);
    expect(_asked(phone), ['GET', 'GET']);
    expect(_onCard(find.text('${t('coding.state.on')} ${t('coding.state.never')}')), findsOneWidget);
    expect(_onCard(find.text(t('coding.state.noDays'))), findsOneWidget);
    await close(tester, phone);
  });

  testWidgets('a token links it: hidden while typed, sent once, kept nowhere on the phone, and the link is read on', (tester) async {
    final phone = await _open(tester, _never);
    await tap(tester, _onCard(find.text(t('coding.link.open'))));
    expect(find.text(t('coding.link.title')), findsOneWidget);
    expect(find.text(t('coding.how')), findsOneWidget, reason: 'where a token is found, and what it has to be allowed');
    expect(find.bySemanticsLabel(t('coding.link.token')), findsOneWidget);

    final field = tester.widget<TextField>(_field());
    expect(field.obscureText, isTrue);
    expect([field.autocorrect, field.enableSuggestions, field.enableIMEPersonalizedLearning], everyElement(isFalse), reason: 'no keyboard learns it');
    expect(field.autofillHints, isEmpty, reason: 'nothing offers to keep it');

    // A token the server would not even try is not sent.
    expect(_button(tester, t('coding.link.submit')).onPressed, isNull);
    for (final typed in ['short', 'waka tok 0123456789']) {
      await tester.enterText(_field(), typed);
      await tester.pump();
      expect(_button(tester, t('coding.link.submit')).onPressed, isNull, reason: typed);
    }

    final now = DateTime.now().toUtc().toIso8601String();
    final today = phone.container.read(sessionProvider).today();
    final first = _linked(lastAt: now, days: 3, firstDay: addDays(today, -2), lastDay: today);
    final sent = <Object?>[];
    phone.server.answers['PUT $_link'] = (http.Request request) {
      sent.add(jsonDecode(request.body));
      phone.server.answers['GET $_link'] = first.toJson();
      return first.toJson();
    };
    await tester.enterText(_field(), '  $_token ');
    await tester.pump();
    await tap(tester, _inWindow(find.text(t('coding.link.submit'))));
    expect(sent, [
      {'token': _token},
    ], reason: 'without the blanks around it');
    expect(find.byType(BottomSheet), findsNothing);
    expect(find.text(t('coding.link.done')), findsOneWidget);
    expect(find.text(t('coding.link.more')), findsOneWidget, reason: 'the first answer is not the last word');

    expect(_onCard(find.text('${t('coding.state.on')} ${t('coding.state.read', {'when': momentText(now, _zone)})}')), findsOneWidget);
    expect(_onCard(find.text(t('coding.state.days', {'n': 3, 'first': _day(addDays(today, -2), today), 'last': dayMonth(today)}))), findsOneWidget);
    expect(find.text(t('coding.noHours')), findsNothing);
    expect(_onCard(find.text(t('coding.link.open'))), findsNothing);
    for (final key in ['coding.refresh.label', 'coding.link.change', 'coding.unlink.open']) {
      expect(_onCard(find.text(t(key))), findsOneWidget, reason: key);
    }
    expect(phone.container.read(codingProvider).daysTurn, 1, reason: 'whoever shows the days asks for them again');

    // Nothing of the token is anywhere on the phone, and nothing of the link either. The database is
    // read through a connection of the test's own: the app's was opened under the clock of the test,
    // and a second question to it would wait for that clock for ever.
    await tester.runAsync(() => phone.container.read(localDbProvider).write('seen', true));
    final kept = await tester.runAsync(() async {
      final db = LocalDb(LocalDb.nameFor(phone.container.read(sessionProvider).userId!));
      final found = [
        for (final key in await db.keys('')) '$key ${await db.read(key, jsonEncode)}',
        for (final op in await db.all()) '${op.method} ${op.path} ${jsonEncode(op.body)}',
      ].join('\n');
      await db.close();
      return found;
    });
    expect(kept, contains('seen'), reason: 'this is the database the app writes to');
    expect(kept, isNot(contains(_token)));
    expect(kept, isNot(contains('coding')));
    expect(find.text(_token), findsNothing);

    // The server reads on, a week a minute: the link is asked about again while the card is on the screen.
    phone.server.answers['GET $_link'] = first.copyWith(days: 10, firstDay: addDays(today, -9)).toJson();
    final before = _asked(phone).length;
    await tester.pump(lookAgain);
    await settle(tester);
    expect(_asked(phone).sublist(before), ['GET']);
    expect(_onCard(find.textContaining(dayMonth(addDays(today, -9)))), findsOneWidget);

    // Changing the token begins with an empty field: nothing shows the one that is kept.
    await tap(tester, _onCard(find.text(t('coding.link.change'))));
    expect(find.text(t('coding.link.changeTitle')), findsOneWidget);
    expect(tester.widget<TextField>(_field()).controller!.text, isEmpty);
    await close(tester, phone);
  });

  testWidgets('a token that is refused is not kept, and the window says that of the token', (tester) async {
    final phone = await _open(tester, _never);
    await tap(tester, _onCard(find.text(t('coding.link.open'))));
    phone.server.answers['PUT $_link'] = _never.copyWith(problem: 'token').toJson();
    await tester.enterText(_field(), _token);
    await tester.pump();
    await tap(tester, _inWindow(find.text(t('coding.link.submit'))));

    expect(_inWindow(find.text(t('coding.link.notKept'))), findsOneWidget);
    expect(_inWindow(find.text(t('coding.refused.token'))), findsOneWidget, reason: 'there was no link to go on working');
    expect(tester.widget<TextField>(_field()).controller!.text, isEmpty, reason: 'sent, it is gone from the phone');
    expect(_button(tester, t('coding.link.submit')).onPressed, isNull);
    // The card behind the window stays as it was: the reason is about the token, not about a link.
    expect(find.text(t('coding.problems.token')), findsNothing);
    expect(_onCard(find.text(t('coding.link.open'))), findsOneWidget);
    expect(phone.container.read(codingProvider).link!.problem, isNull);

    // A reason this app does not know yet is still said.
    phone.server.answers['PUT $_link'] = _never.copyWith(problem: 'later').toJson();
    await tester.enterText(_field(), _token);
    await tester.pump();
    await tap(tester, _inWindow(find.text(t('coding.link.submit'))));
    expect(_inWindow(find.text(t('coding.refused.other'))), findsOneWidget);
    await close(tester, phone);
  });

  testWidgets('a token refused while a link was there leaves that link working, and says so', (tester) async {
    final lastAt = DateTime.now().toUtc().toIso8601String();
    final was = _linked(lastAt: lastAt, days: 1, firstDay: '2025-03-09', lastDay: '2025-03-09');
    final phone = await _open(tester, was);
    expect(_onCard(find.text(t('coding.state.oneDay', {'day': dayMonthYear('2025-03-09')}))), findsOneWidget, reason: 'a day of another year has its year');

    await tap(tester, _onCard(find.text(t('coding.link.change'))));
    // The answer is the link as it was, with why this token was not taken.
    phone.server.answers['PUT $_link'] = was.copyWith(problem: 'rights').toJson();
    await tester.enterText(_field(), _token);
    await tester.pump();
    await tap(tester, _inWindow(find.text(t('coding.link.submit'))));
    expect(_inWindow(find.text(t('coding.link.notKept'))), findsOneWidget);
    expect(_inWindow(find.text('${t('coding.refused.rights')} ${t('coding.link.stillWorks')}')), findsOneWidget);
    expect(find.text(t('coding.problems.rights')), findsNothing, reason: 'nothing is wrong with the link');
    expect(phone.container.read(codingProvider).daysTurn, 0);
    await tap(tester, find.byTooltip(t('common.close')));

    // A link whose own token stopped working is not said to work.
    phone.server.answers['GET $_link'] = was.copyWith(problem: 'token').toJson();
    phone.container.read(resumedProvider.notifier).state++;
    await settle(tester);
    expect(_onCard(find.text(t('coding.problems.token'))), findsOneWidget);
    await tap(tester, _onCard(find.text(t('coding.link.change'))));
    phone.server.answers['PUT $_link'] = was.copyWith(problem: 'busy').toJson();
    await tester.enterText(_field(), _token);
    await tester.pump();
    await tap(tester, _inWindow(find.text(t('coding.link.submit'))));
    expect(_inWindow(find.text(t('coding.refused.busy'))), findsOneWidget);
    expect(find.textContaining(t('coding.link.stillWorks')), findsNothing);
    await close(tester, phone);
  });

  testWidgets('a token without the right to the hours of a day is kept, and the card says what that means', (tester) async {
    final phone = await _open(tester, _never);
    await tap(tester, _onCard(find.text(t('coding.link.open'))));
    final totals = _linked(hours: false, lastAt: DateTime.now().toUtc().toIso8601String(), days: 2, firstDay: '2026-12-22', lastDay: '2026-12-23');
    phone.server.answers['PUT $_link'] = totals.toJson();
    await tester.enterText(_field(), _token);
    await tester.pump();
    await tap(tester, _inWindow(find.text(t('coding.link.submit'))));
    expect(find.byType(BottomSheet), findsNothing);
    expect(find.text(t('coding.link.done')), findsOneWidget);
    expect(_onCard(find.text(t('coding.noHours'))), findsOneWidget);
    await close(tester, phone);
  });

  testWidgets('what went wrong at the last reading is said on the card, and reading now tells how it went', (tester) async {
    final lastAt = DateTime.now().toUtc().subtract(const Duration(hours: 2)).toIso8601String();
    final link = _linked(lastAt: lastAt, days: 4, firstDay: '2026-12-20', lastDay: '2026-12-23');
    final phone = await _open(tester, link.copyWith(problem: 'token'));
    expect(_onCard(find.text(t('coding.problems.token'))), findsOneWidget);
    for (final key in ['coding.refresh.label', 'coding.link.change', 'coding.unlink.open']) {
      expect(_onCard(find.text(t(key))), findsOneWidget, reason: 'a link with a problem is still a link: $key');
    }

    // Read now, and it worked.
    final now = DateTime.now().toUtc().toIso8601String();
    phone.server.answers['POST /api/v1/coding/refresh'] = link.copyWith(lastAt: now).toJson();
    phone.server.answers['GET $_link'] = link.copyWith(lastAt: now).toJson();
    await tap(tester, _onCard(find.text(t('coding.refresh.label'))));
    expect(_asked(phone).last, 'POST refresh');
    expect(find.text(t('coding.refresh.done')), findsOneWidget);
    expect(find.text(t('coding.problems.token')), findsNothing);
    expect(_onCard(find.textContaining(momentText(now, _zone))), findsOneWidget);
    expect(phone.container.read(codingProvider).daysTurn, 1);

    // Asked for again too soon is no failure: the days were read a moment ago.
    phone.server.answers['POST /api/v1/coding/refresh'] = (http.Request _) => FakeServer.problem(429, 'rate_limited');
    await tap(tester, _onCard(find.text(t('coding.refresh.label'))));
    expect(find.text(t('coding.refresh.wait')), findsOneWidget);
    expect(find.text(t('errors.rate_limited')), findsNothing);
    expect(find.text(t('coding.refresh.done')), findsNothing);
    expect(_onCard(find.textContaining(momentText(now, _zone))), findsOneWidget, reason: 'the card stays as it was');

    // Read now, and WakaTime did not answer: the card says it, and no word says that it was read.
    for (final (problem, key) in [('unreachable', 'coding.problems.unreachable'), ('busy', 'coding.problems.busy'), ('later', 'coding.problems.other')]) {
      phone.server.answers['POST /api/v1/coding/refresh'] = link.copyWith(problem: problem).toJson();
      await tap(tester, _onCard(find.text(t('coding.refresh.label'))));
      expect(_onCard(find.text(t(key))), findsOneWidget, reason: problem);
      expect(find.text(t('coding.refresh.done')), findsNothing, reason: problem);
    }

    // Without a connection the person is told, and what the card knew stays on it.
    phone.server.online = false;
    await tap(tester, _onCard(find.text(t('coding.refresh.label'))));
    expect(find.text(t('errors.network')), findsWidgets);
    expect(_onCard(find.text(t('coding.problems.other'))), findsOneWidget);
    await close(tester, phone);
  });

  testWidgets('undone without its days, the token is gone and the days stay until they are removed as well', (tester) async {
    final link = _linked(lastAt: DateTime.now().toUtc().toIso8601String(), days: 12, firstDay: '2026-12-12', lastDay: '2026-12-23');
    final phone = await _open(tester, link);
    await tap(tester, _onCard(find.text(t('coding.unlink.open'))));
    expect(find.text(t('coding.unlink.title')), findsOneWidget);
    expect(find.text(t('coding.unlink.lead')), findsOneWidget);
    expect(tester.widget<CheckRow>(find.widgetWithText(CheckRow, t('coding.unlink.withDays'))).value, isFalse, reason: 'the days stay unless asked');
    expect(_field(), findsNothing);

    // Without a connection the window says so and stays, for another try.
    phone.server.online = false;
    await tap(tester, _inWindow(find.text(t('coding.unlink.submit'))));
    expect(_inWindow(find.text(t('errors.network'))), findsOneWidget);
    phone.server.online = true;

    final stayed = _never.copyWith(days: 12, firstDay: '2026-12-12', lastDay: '2026-12-23');
    phone.server.answers['DELETE $_link'] = stayed.toJson();
    phone.server.answers['GET $_link'] = stayed.toJson();
    await tap(tester, _inWindow(find.text(t('coding.unlink.submit'))));
    expect(_asked(phone).last, 'DELETE days=false');
    expect(find.byType(BottomSheet), findsNothing);
    expect(find.text(t('coding.unlink.done')), findsOneWidget);
    expect(phone.container.read(codingProvider).daysTurn, 0, reason: 'the days are as they were');

    expect(_onCard(find.text(t('coding.state.off'))), findsOneWidget);
    expect(_onCard(find.textContaining(dayMonth('2026-12-12'))), findsOneWidget);
    expect(_onCard(find.text(t('coding.link.open'))), findsOneWidget, reason: 'it can be linked again');
    expect(_onCard(find.text(t('coding.refresh.label'))), findsNothing);

    // The days that stayed go with one more yes.
    await tap(tester, _onCard(find.text(t('coding.forget.open'))));
    expect(find.text(t('coding.forget.title')), findsOneWidget);
    expect(find.text(t('coding.forget.lead')), findsOneWidget);
    expect(_inWindow(find.byType(CheckRow)), findsNothing);
    phone.server.answers['DELETE $_link'] = _never.toJson();
    phone.server.answers['GET $_link'] = _never.toJson();
    await tap(tester, _inWindow(find.text(t('coding.forget.submit'))));
    expect(_asked(phone).last, 'DELETE days=true');
    expect(find.text(t('coding.forget.done')), findsOneWidget);
    expect(find.text(t('coding.state.off')), findsNothing);
    expect(find.text(t('coding.forget.open')), findsNothing);
    expect(phone.container.read(codingProvider).daysTurn, 1);
    await close(tester, phone);
  });

  testWidgets('undone with its days, both go at once, and a link without days asks nothing about them', (tester) async {
    final link = _linked(lastAt: DateTime.now().toUtc().toIso8601String(), days: 12, firstDay: '2026-12-12', lastDay: '2026-12-23');
    final phone = await _open(tester, link);
    await tap(tester, _onCard(find.text(t('coding.unlink.open'))));
    await tap(tester, find.text(t('coding.unlink.withDays')));
    phone.server.answers['DELETE $_link'] = _never.toJson();
    phone.server.answers['GET $_link'] = _never.toJson();
    await tap(tester, _inWindow(find.text(t('coding.unlink.submit'))));
    expect(_asked(phone).last, 'DELETE days=true');
    expect(find.text(t('coding.unlink.doneWithDays')), findsOneWidget);
    expect(find.text(t('coding.state.off')), findsNothing, reason: 'nothing stayed');
    expect(find.text(t('coding.forget.open')), findsNothing);
    expect(_onCard(find.text(t('coding.link.open'))), findsOneWidget);

    // Linked again, with no day read yet: there are no days to ask about.
    phone.server.answers['GET $_link'] = _linked().toJson();
    phone.container.read(resumedProvider.notifier).state++;
    await settle(tester);
    await tap(tester, _onCard(find.text(t('coding.unlink.open'))));
    expect(_inWindow(find.byType(CheckRow)), findsNothing);
    phone.server.answers['DELETE $_link'] = _never.toJson();
    await tap(tester, _inWindow(find.text(t('coding.unlink.submit'))));
    expect(_asked(phone).last, 'DELETE days=false');
    expect(find.text(t('coding.unlink.done')), findsOneWidget);
    await close(tester, phone);
  });

  testWidgets('without a connection the card says that it could not look, and nothing of it was kept to show', (tester) async {
    final phone = await openAt(tester, '/', {'GET $_link': _linked(lastAt: DateTime.now().toUtc().toIso8601String()).toJson()});
    phone.server.online = false;
    phone.container.read(routerProvider).go('/settings');
    await settle(tester);
    await _reach(tester);
    expect(_onCard(find.text(t('coding.title'))), findsOneWidget);
    expect(_onCard(find.text(t('coding.failed'))), findsOneWidget);
    expect(find.text(t('coding.state.on')), findsNothing);
    expect(_onCard(find.text(t('coding.link.open'))), findsNothing, reason: 'nobody knows whether it is linked');

    phone.server.online = true;
    await tap(tester, _onCard(find.text(t('common.retry'))));
    expect(find.text(t('coding.failed')), findsNothing);
    expect(_onCard(find.textContaining(t('coding.state.on'))), findsOneWidget);

    // What is on the card stays when asking again fails: it is still what the server last said.
    phone.server.online = false;
    phone.container.read(resumedProvider.notifier).state++;
    await settle(tester);
    expect(find.text(t('coding.failed')), findsNothing);
    expect(_onCard(find.textContaining(t('coding.state.on'))), findsOneWidget);

    // A token typed without a connection is not sent, so it stays in the field for another try.
    await tap(tester, _onCard(find.text(t('coding.link.change'))));
    await tester.enterText(_field(), _token);
    await tester.pump();
    await tap(tester, _inWindow(find.text(t('coding.link.submit'))));
    expect(_inWindow(find.text(t('errors.network'))), findsOneWidget);
    expect(tester.widget<TextField>(_field()).controller!.text, _token);
    await tap(tester, find.byTooltip(t('common.close')));

    // Closed and opened again, the app knows nothing of the link: it lived in memory only.
    await tester.pumpWidget(const SizedBox());
    await tester.runAsync(() => phone.restart());
    await tester.pumpWidget(phone.app);
    await settle(tester);
    phone.container.read(routerProvider).go('/settings');
    await settle(tester);
    await _reach(tester);
    expect(_onCard(find.text(t('coding.failed'))), findsOneWidget);
    expect(find.textContaining(t('coding.state.on')), findsNothing);
    await close(tester, phone);
  });
}
