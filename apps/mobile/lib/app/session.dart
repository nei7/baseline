import 'dart:async';
import 'dart:convert';

import 'package:flutter/services.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

import '../api/api_client.dart';
import '../api/auth_api.dart';
import '../api/problem.dart';
import '../api/schema.g.dart';
import '../domain/dates.dart';
import 'store.dart';

/// Where the token is kept: encrypted with a key that never leaves the phone.
abstract interface class SecretStore {
  Future<String?> read();
  Future<void> write(String value);
}

class KeystoreSecrets implements SecretStore {
  static const _storage = FlutterSecureStorage();
  static const _key = 'session';

  @override
  Future<String?> read() async {
    try {
      return await _storage.read(key: _key);
    } on PlatformException {
      // The key is gone (the phone was reset in part): what it locked cannot be opened again.
      await _storage.deleteAll();
      return null;
    }
  }

  @override
  Future<void> write(String value) => _storage.write(key: _key, value: value);
}

/// Who is logged in, and where. [me] is null for nobody.
class Session extends Store {
  Session(this.api, this._secrets, {String firstServer = ''}) : auth = AuthApi(api) {
    api.server = firstServer;
    api.onSessionEnded = _ended;
  }

  final Api api;
  final AuthApi auth;
  final SecretStore _secrets;

  Me? me;

  /// True when [me] comes from the stored copy because the server could not be reached.
  bool stale = false;

  String? get userId => me?.user.id;
  Profile? get profile => me?.profile;
  String get timeZone => profile?.timeZone ?? 'Europe/Warsaw';

  /// The day it is for this person: their day may start at three in the morning.
  LocalDate today([DateTime? now]) => localDateAt(now ?? DateTime.now(), timeZone, profile?.dayStartHour ?? 0);

  Future<void> _keep() => _secrets.write(jsonEncode({'server': api.server, 'token': api.token, 'me': me?.toJson()}));

  /// What the phone remembers, so that the app opens at once and without a connection. Whether
  /// the session still holds is asked right after ([refresh]).
  Future<void> restore() async {
    final stored = await _secrets.read();
    if (stored == null) return;
    try {
      final kept = jsonDecode(stored) as Json;
      final (server, token, me) = (kept['server'], kept['token'], kept['me']);
      if (server is String && server.isNotEmpty) api.server = server;
      if (token is! String || me == null) return;
      this.me = Me.fromJson(me as Json);
      api.token = token;
    } on Exception {
      me = null;
    } on TypeError {
      me = null;
    }
  }

  Future<void> _set(Me? next) async {
    me = next;
    stale = false;
    changed();
    await _keep();
  }

  /// Asks the server who is logged in. Without a connection the person known so far stays.
  Future<void> refresh() async {
    if (api.token == null) return;
    try {
      await _set(await api.getMe());
    } on ApiProblem catch (problem) {
      if (me == null) rethrow;
      if (!problem.isNetwork || stale) return;
      stale = true;
      changed();
    }
  }

  void _ended() {
    api.token = null;
    unawaited(_set(null));
  }

  Future<void> signIn(String server, String email, String password) async {
    api.server = server;
    await auth.signIn(email, password);
    await _set(await api.getMe());
  }

  Future<void> signUp({required String name, required String email, required String password, required String inviteToken}) async {
    await auth.signUp(name: name, email: email, password: password, inviteToken: inviteToken);
    await _set(await api.getMe());
  }

  Future<void> changePassword(String current, String next) async {
    await auth.changePassword(current, next);
    await _keep();
  }

  /// The highest pulse goes with it even when there is none: left out, the server keeps the one it
  /// has, and only a null clears it. The body the contract makes leaves a null out.
  Future<void> saveProfile(Profile profile) async =>
      _set(Me.fromJson(await api.send('PUT', ApiPath.putProfile(), {...profile.toJson(), 'maxHeartRate': profile.maxHeartRate}) as Json));

  Future<void> signOut() async {
    await auth.signOut();
    await _set(null);
  }

  /// The account is gone, and the server knows it already.
  Future<void> forget() async {
    api.token = null;
    await _set(null);
  }
}
