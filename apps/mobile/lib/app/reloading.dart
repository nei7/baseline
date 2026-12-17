import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../api/problem.dart';
import '../widgets/basics.dart';

/// Counts how often the app came back to the front.
final resumedProvider = StateProvider<int>((ref) => 0);

/// A screen that asks for its data when it opens, and again when the person comes back to the app.
mixin Reloading<W extends ConsumerStatefulWidget> on ConsumerState<W> {
  Future<void> load();

  @override
  void initState() {
    super.initState();
    // Not during the build: an answer kept on the phone may change what the screen watches at once.
    scheduleMicrotask(_load);
    ref.listenManual(resumedProvider, (_, _) => _load());
  }

  void _load() {
    if (mounted) unawaited(load());
  }
}

/// The content of a screen that needs one answer from the server.
class Answer<T> extends StatelessWidget {
  const Answer(this.value, {super.key, required this.onRetry, required this.builder});
  final AsyncValue<T> value;
  final VoidCallback onRetry;
  final Widget Function(T data) builder;

  @override
  Widget build(BuildContext context) => switch (value) {
    AsyncValue(:final valueOrNull?) => builder(valueOrNull),
    AsyncError(:final error) => Waiting(errorKey: problemMessageKey(error), onRetry: onRetry),
    _ => const Waiting(),
  };
}
