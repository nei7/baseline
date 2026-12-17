import 'package:flutter/foundation.dart';

/// What a screen watches. An answer may come after the store is gone (the person logged out), so
/// telling about a change is safe at any time.
abstract class Store extends ChangeNotifier {
  bool _gone = false;
  bool get isGone => _gone;

  void changed() {
    if (!_gone) notifyListeners();
  }

  @override
  void dispose() {
    _gone = true;
    super.dispose();
  }
}
