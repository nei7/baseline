import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:http/http.dart' as http;

import 'problem.dart';
import 'schema.g.dart';

/// The server this phone talks to, and the calls it answers. Logging in gives a signed token,
/// which goes with every request; there are no cookies.
class Api extends ApiCalls {
  Api(this._http, {this.timeout = const Duration(seconds: 20)});

  final http.Client _http;
  final Duration timeout;

  /// `https://baseline.example.com`, without a slash at the end.
  String server = '';
  String? token;

  /// Called when the server says that the session has ended.
  void Function()? onSessionEnded;

  /// Called when an answer comes again after a request that got none.
  void Function()? onBackOnline;
  bool _offline = false;

  http.Request _request(String method, String path, [Object? body, Map<String, String> headers = const {}]) {
    final request = http.Request(method, Uri.parse('$server$path'))..followRedirects = false;
    request.headers.addAll(headers);
    if (token case final token?) request.headers['authorization'] = 'Bearer $token';
    if (body != null) {
      request.headers['content-type'] = 'application/json';
      request.bodyBytes = utf8.encode(jsonEncode(body));
    }
    return request;
  }

  Future<T> _reaching<T>(Future<T> Function() call) async {
    try {
      final answer = await call();
      if (_offline) {
        _offline = false;
        onBackOnline?.call();
      }
      return answer;
    } on ApiProblem {
      rethrow;
    } on Exception catch (error) {
      // No connection, no such server, a certificate that is not trusted, or no answer in time.
      if (error is! IOException && error is! http.ClientException && error is! TimeoutException) rethrow;
      _offline = true;
      throw ApiProblem.network;
    }
  }

  /// Sends a request as it is and hands the answer over, whatever it says.
  Future<http.Response> exchange(String method, String path, {Object? body, Map<String, String> headers = const {}, Duration? within}) =>
      _reaching(() async => http.Response.fromStream(await _http.send(_request(method, path, body, headers))).timeout(within ?? timeout));

  @override
  Future<dynamic> send(String method, String path, [Json? body]) => _told(exchange(method, path, body: body));

  /// [send] for something as large as a photograph, which takes its time over a weak connection.
  Future<dynamic> upload(String method, String path, Json body) => _told(exchange(method, path, body: body, within: const Duration(minutes: 2)));

  Future<dynamic> _told(Future<http.Response> answer) async {
    final response = await answer;
    final decoded = decode(response);
    if (response.statusCode >= 200 && response.statusCode < 300) return decoded;
    throw _refused(response.statusCode, decoded);
  }

  /// A file, as bytes.
  Future<List<int>> download(String path) async {
    final response = await exchange('GET', path);
    if (response.statusCode == 200) return response.bodyBytes;
    throw _refused(response.statusCode, decode(response));
  }

  /// An answer that comes in parts, such as what the assistant is writing.
  Stream<String> stream(String method, String path, Json body, {Future<void>? until}) async* {
    final request = http.AbortableRequest(method, Uri.parse('$server$path'), abortTrigger: until)
      ..followRedirects = false
      ..headers.addAll({'authorization': 'Bearer $token', 'content-type': 'application/json', 'accept': 'text/event-stream'})
      ..bodyBytes = utf8.encode(jsonEncode(body));
    final response = await _reaching(() => _http.send(request).timeout(timeout));
    if (response.statusCode != 200) {
      final whole = await http.Response.fromStream(response);
      throw _refused(whole.statusCode, decode(whole));
    }
    try {
      yield* response.stream.transform(utf8.decoder);
    } on http.RequestAbortedException {
      return;
    } on Exception {
      throw ApiProblem.network;
    }
  }

  ApiProblem _refused(int status, Object? body) {
    final problem = ApiProblem.of(status, body);
    if (status == 401 && token != null) onSessionEnded?.call();
    return problem;
  }

  static Object? decode(http.Response response) {
    if (response.bodyBytes.isEmpty) return null;
    try {
      return jsonDecode(utf8.decode(response.bodyBytes));
    } on FormatException {
      return null;
    }
  }
}

/// An address as a person types it, made into the one requests start with; null when it is none.
String? serverAddress(String typed) {
  final text = typed.trim();
  if (text.isEmpty || text.contains(RegExp(r'\s'))) return null;
  final uri = Uri.tryParse(text.contains('://') ? text : 'https://$text');
  if (uri == null || uri.host.isEmpty || (uri.scheme != 'https' && uri.scheme != 'http')) return null;
  return uri.hasPort ? '${uri.scheme}://${uri.host}:${uri.port}' : '${uri.scheme}://${uri.host}';
}

/// The server and the token out of the link a person got with an invitation.
({String server, String token})? inviteFromLink(String text) {
  final uri = Uri.tryParse(text.trim());
  final token = uri?.queryParameters['invite'];
  final server = uri == null ? null : serverAddress(text);
  return server == null || token == null || token.isEmpty ? null : (server: server, token: token);
}
