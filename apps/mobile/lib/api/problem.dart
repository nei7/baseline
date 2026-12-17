import 'schema.g.dart';

/// What a failed call to the API throws. [code] is the stable reason (`network` when no answer
/// came at all); the text shown to the person comes from the translations, never from the server's
/// own sentence.
class ApiProblem implements Exception {
  const ApiProblem(this.code, this.status, [this.issues = const []]);

  static const network = ApiProblem('network', 0);

  /// The answer of the server to a request it did not carry out.
  factory ApiProblem.of(int status, Object? body) {
    if (body is Json && body['code'] is String && body['issues'] is List) {
      try {
        final problem = Problem.fromJson(body);
        return ApiProblem(problem.code.wire, problem.status, problem.issues);
      } on ContractMismatch {
        return ApiProblem('unknown', status);
      }
    }
    return ApiProblem(status == 401 ? 'unauthorized' : 'unknown', status);
  }

  final String code;
  final int status;
  final List<ProblemIssue> issues;

  bool get isNetwork => code == 'network';

  @override
  String toString() => 'ApiProblem($code, $status)';
}

/// The key of the message for anything a call may throw.
String problemMessageKey(Object error) => switch (error) {
  ApiProblem(:final code) => 'errors.$code',
  AuthProblem(:final messageKey) => messageKey,
  // The server answered with something this version cannot read.
  ContractMismatch() || TypeError() => 'errors.outdated',
  _ => 'errors.unknown',
};

/// Why logging in, registering or changing the password failed. These routes belong to Better
/// Auth, not to the contract.
class AuthProblem implements Exception {
  const AuthProblem(this.messageKey, this.code);

  factory AuthProblem.of(int status, Object? body) {
    final code = body is Json && body['code'] is String ? body['code'] as String : '';
    if (status == 429) return AuthProblem('errors.rate_limited', code);
    return AuthProblem(_keys[code] ?? 'errors.unknown', code.isEmpty ? '$status' : code);
  }

  final String messageKey;
  final String code;

  static const _keys = {
    'INVALID_EMAIL_OR_PASSWORD': 'auth.login.invalid',
    'INVITE_REQUIRED': 'auth.register.inviteRefused',
    'USER_ALREADY_EXISTS': 'auth.register.emailTaken',
    'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL': 'auth.register.emailTaken',
    'INVALID_PASSWORD': 'account.wrongPassword',
    'PASSWORD_TOO_SHORT': 'auth.register.passwordTooShort',
    'INVALID_EMAIL': 'errors.validation_error',
  };

  @override
  String toString() => 'AuthProblem($code)';
}
