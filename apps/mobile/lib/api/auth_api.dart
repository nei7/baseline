import 'api_client.dart';
import 'problem.dart';
import 'schema.g.dart';

/// Logging in and out. The answer to everything that starts a session carries its token.
class AuthApi {
  const AuthApi(this._api);
  final Api _api;

  /// The header in which the server hands the token over (SESSION_TOKEN_HEADER in apps/api).
  static const _tokenHeader = 'set-auth-token';

  Future<void> signIn(String email, String password) async =>
      _api.token = await _post('/sign-in/email', {'email': email, 'password': password, 'rememberMe': true});

  Future<void> signUp({required String name, required String email, required String password, required String inviteToken}) async =>
      _api.token = await _post('/sign-up/email', {'name': name, 'email': email, 'password': password}, {'x-invite-token': inviteToken});

  /// Every other device has to log in again, and this one gets a new token.
  Future<void> changePassword(String current, String next) async =>
      _api.token = await _post('/change-password', {'currentPassword': current, 'newPassword': next, 'revokeOtherSessions': true});

  Future<void> signOut() async {
    await _post('/sign-out', const {}, const {}, false);
    _api.token = null;
  }

  Future<String?> _post(String path, Json body, [Map<String, String> headers = const {}, bool startsSession = true]) async {
    try {
      final response = await _api.exchange('POST', '/api/auth$path', body: body, headers: headers);
      if (response.statusCode != 200) throw AuthProblem.of(response.statusCode, Api.decode(response));
      final token = response.headers[_tokenHeader];
      // Something answered, but not a Baseline server that knows this app.
      if (startsSession && (token == null || token.isEmpty)) throw const AuthProblem('server.notBaseline', 'no_token');
      return token;
    } on ApiProblem {
      throw const AuthProblem('errors.network', 'network');
    }
  }
}
