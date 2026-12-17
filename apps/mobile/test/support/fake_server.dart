import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:baseline/api/schema.g.dart';
import 'package:baseline/app/session.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

/// A server made of answers the test writes down: `'GET /api/v1/me': …`. A request nobody expected
/// fails the test that made it.
class FakeServer {
  FakeServer([Map<String, Object?> answers = const {}]) : answers = {...answers};

  /// By method and path, without the question mark. The value is the body, or a function of the request.
  final Map<String, Object?> answers;
  final List<http.Request> requests = [];
  bool online = true;

  late final http.Client client = MockClient((request) async {
    if (!online) throw const SocketException('no network');
    requests.add(request);
    final key = '${request.method} ${request.url.path}';
    // A key that ends with * stands for every path that begins with the rest of it.
    final found = answers.containsKey(key)
        ? key
        : answers.keys.where((pattern) => pattern.endsWith('*') && key.startsWith(pattern.substring(0, pattern.length - 1))).firstOrNull;
    if (found == null) return http.Response('{}', 404, headers: _json);
    var answer = answers[found];
    if (answer is FutureOr<Object?> Function(http.Request)) answer = await answer(request);
    return answer is http.Response ? answer : http.Response.bytes(utf8.encode(jsonEncode(answer)), 200, headers: _json);
  });

  static const _json = {'content-type': 'application/json'};

  static http.Response problem(int status, String code) => http.Response.bytes(
    utf8.encode(jsonEncode({'type': 'about:blank', 'title': code, 'status': status, 'code': code, 'issues': <Object>[]})),
    status,
    headers: _json,
  );

  Iterable<String> get log => requests.map((request) => '${request.method} ${request.url.path}');
}

class MemorySecrets implements SecretStore {
  String? kept;
  @override
  Future<String?> read() async => kept;
  @override
  Future<void> write(String value) async => kept = value;
}

const ala = Me(
  user: MeUser(id: '0191f5f0-0000-7000-8000-000000000001', email: 'ala@example.test', name: 'Ala'),
  profile: Profile(displayName: 'Ala', locale: AppLocale.pl, timeZone: 'Europe/Warsaw', dayStartHour: 3, sex: null, birthDate: null, heightCm: null),
);
