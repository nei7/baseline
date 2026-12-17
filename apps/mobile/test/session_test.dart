import 'dart:convert';

import 'package:baseline/api/api_client.dart';
import 'package:baseline/api/problem.dart';
import 'package:baseline/app/session.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:timezone/data/latest_all.dart' as zones;

import 'support/fake_server.dart';

http.Response _withToken(String token) => http.Response('{}', 200, headers: {'set-auth-token': token});

void main() {
  setUpAll(zones.initializeTimeZones);

  (Session, FakeServer, MemorySecrets) start([Map<String, Object?> answers = const {}]) {
    final server = FakeServer({'GET /api/v1/me': ala.toJson(), 'POST /api/auth/sign-in/email': (http.Request _) => _withToken('one'), ...answers});
    final secrets = MemorySecrets();
    return (Session(Api(server.client), secrets), server, secrets);
  }

  test('logging in keeps the token, sends it with every request, and no cookie', () async {
    final (session, server, secrets) = start();
    await session.signIn('https://baseline.example.com', 'ala@example.test', 'secret');
    expect(session.profile?.displayName, 'Ala');
    expect(server.requests.last.headers['authorization'], 'Bearer one');
    expect(server.requests.every((request) => !request.headers.containsKey('cookie') && !request.headers.containsKey('origin')), isTrue);

    // Another start of the app, without a connection: the person is still there.
    server.online = false;
    final again = Session(Api(server.client), secrets);
    await again.restore();
    expect(again.userId, ala.user.id);
    expect(again.api.server, 'https://baseline.example.com');
    await again.refresh();
    expect(again.stale, isTrue);
    expect(again.userId, ala.user.id);
  });

  test('a session that ended on the server ends here too', () async {
    final (session, server, secrets) = start();
    await session.signIn('https://baseline.example.com', 'ala@example.test', 'secret');
    server.answers['GET /api/v1/me'] = (http.Request _) => FakeServer.problem(401, 'unauthorized');
    await expectLater(session.refresh(), throwsA(isA<ApiProblem>()));
    expect(session.me, isNull);
    expect((jsonDecode(secrets.kept!) as Map)['token'], isNull);
    // The address stays: the next login needs only the password.
    expect((jsonDecode(secrets.kept!) as Map)['server'], 'https://baseline.example.com');
  });

  test('a new password brings a new token', () async {
    final (session, _, secrets) = start({'POST /api/auth/change-password': (http.Request _) => _withToken('two')});
    await session.signIn('https://baseline.example.com', 'ala@example.test', 'secret');
    await session.changePassword('secret', 'another secret');
    expect(session.api.token, 'two');
    expect(secrets.kept, contains('"two"'));
  });

  test('without the server nobody is logged out, and what was kept stays', () async {
    final (session, server, _) = start();
    await session.signIn('https://baseline.example.com', 'ala@example.test', 'secret');
    server.online = false;
    await expectLater(session.signOut(), throwsA(isA<AuthProblem>()));
    expect(session.userId, ala.user.id);
  });

  test('a page that is not a Baseline server is said to be one', () async {
    final (session, _, _) = start({'POST /api/auth/sign-in/email': (http.Request _) => http.Response('<html>', 200)});
    await expectLater(
      session.signIn('https://example.com', 'ala@example.test', 'secret'),
      throwsA(isA<AuthProblem>().having((problem) => problem.messageKey, 'messageKey', 'server.notBaseline')),
    );
    expect(session.me, isNull);
  });

  test('the day starts when the person says it does', () {
    final (session, _, _) = start();
    session.me = ala;
    expect(session.today(DateTime.utc(2026, 12, 17, 1, 30)), '2026-12-16');
    expect(session.today(DateTime.utc(2026, 12, 17, 2, 30)), '2026-12-17');
  });

  test('an answer after silence says that the connection is back', () async {
    final (session, server, _) = start();
    var back = 0;
    session.api
      ..server = 'https://baseline.example.com'
      ..token = 'one'
      ..onBackOnline = () => back++;
    server.online = false;
    await expectLater(session.api.getMe(), throwsA(isA<ApiProblem>().having((problem) => problem.isNetwork, 'isNetwork', isTrue)));
    server.online = true;
    await session.api.getMe();
    await session.api.getMe();
    expect(back, 1);
  });

  test('addresses and invitations are read the way people paste them', () {
    expect(serverAddress(' baseline.example.com '), 'https://baseline.example.com');
    expect(serverAddress('https://baseline.example.com/login'), 'https://baseline.example.com');
    expect(serverAddress('http://10.0.2.2:8787/'), 'http://10.0.2.2:8787');
    expect(serverAddress('to nie adres'), isNull);
    expect(serverAddress('ftp://example.com'), isNull);
    expect(inviteFromLink('https://baseline.example.com/register?invite=abc'), (server: 'https://baseline.example.com', token: 'abc'));
    expect(inviteFromLink('https://baseline.example.com/register'), isNull);
  });
}
