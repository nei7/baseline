import 'package:flutter/material.dart';

/// The background of a screen. The frame with the tabs is one for all of them, so a screen without
/// its own background would let the one below show through while they change places. It is a
/// Material and not only a colour, because taps draw their ripples on the nearest one.
class ScreenGround extends StatelessWidget {
  const ScreenGround({super.key, required this.child});
  final Widget child;

  @override
  Widget build(BuildContext context) => Material(color: Theme.of(context).scaffoldBackgroundColor, child: child);
}

/// How one screen gives way to another: as Android does it, together with the gesture of going back.
class ScreenTransitions extends PredictiveBackPageTransitionsBuilder {
  const ScreenTransitions();

  /// Tells the tabs, which have no transition of their own, to leave when a screen opens over them.
  /// Without it they would stand still under the new one.
  @override
  DelegatedTransitionBuilder get delegatedTransition => _leave;

  static Widget? _leave(BuildContext context, Animation<double> animation, Animation<double> secondary, bool allowSnapshotting, Widget? child) {
    // Under a finger going back the screen below is meant to be seen.
    if (Navigator.of(context).userGestureInProgress) return child;
    return const FadeForwardsPageTransitionsBuilder().delegatedTransition!(context, animation, secondary, allowSnapshotting, child);
  }

  @override
  Widget buildTransitions<T>(PageRoute<T> route, BuildContext context, Animation<double> animation, Animation<double> secondaryAnimation, Widget child) =>
      super.buildTransitions(route, context, animation, secondaryAnimation, ScreenGround(child: child));
}
