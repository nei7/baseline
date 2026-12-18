import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// The camera as a reader of barcodes. The picture is read on the phone, by a library inside the
/// app, and is neither kept nor sent anywhere.
abstract interface class BarcodeCamera {
  /// Whether Android lets the app use the camera.
  Future<bool> allowed();

  /// Asks the person, through Android. False when they said no, now or before, or there is no camera.
  Future<bool> ask();

  /// Opens the settings of the app in Android: after a second "no" only they can change it.
  Future<void> openSettings();

  /// What the camera sees. [onCode] gets every code as it is read, again and again while it is in
  /// view; [onFailed] is told when the camera does not start, for example taken by another app.
  Widget view({required ValueChanged<String> onCode, required VoidCallback onFailed, required bool light});
}

class PhoneCamera implements BarcodeCamera {
  const PhoneCamera();
  static const _device = MethodChannel('baseline/device');

  Future<bool> _yes(String question) async => await _device.invokeMethod<bool>(question) ?? false;

  @override
  Future<bool> allowed() => _yes('cameraAllowed');
  @override
  Future<bool> ask() => _yes('askForCamera');
  @override
  Future<void> openSettings() => _device.invokeMethod<void>('appSettings');
  @override
  Widget view({required ValueChanged<String> onCode, required VoidCallback onFailed, required bool light}) =>
      _ScannerView(onCode: onCode, onFailed: onFailed, light: light);
}

/// ScannerView.kt. Taking it off the screen lets go of the camera.
class _ScannerView extends StatefulWidget {
  const _ScannerView({required this.onCode, required this.onFailed, required this.light});
  final ValueChanged<String> onCode;
  final VoidCallback onFailed;
  final bool light;

  @override
  State<_ScannerView> createState() => _ScannerViewState();
}

class _ScannerViewState extends State<_ScannerView> {
  MethodChannel? _channel;

  void _made(int id) {
    if (!mounted) return;
    _channel = MethodChannel('baseline/scanner_$id')
      ..setMethodCallHandler((call) async {
        if (!mounted) return;
        if (call.method == 'code') widget.onCode(call.arguments as String);
        if (call.method == 'failed') widget.onFailed();
      })
      ..invokeMethod<void>('start');
  }

  @override
  void didUpdateWidget(_ScannerView old) {
    super.didUpdateWidget(old);
    if (widget.light != old.light) _channel?.invokeMethod<void>('light', widget.light);
  }

  @override
  void dispose() {
    _channel?.setMethodCallHandler(null);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AndroidView(viewType: 'baseline/scanner', onPlatformViewCreated: _made);
}

class NoCamera implements BarcodeCamera {
  const NoCamera();
  @override
  Future<bool> allowed() async => false;
  @override
  Future<bool> ask() async => false;
  @override
  Future<void> openSettings() async {}
  @override
  Widget view({required ValueChanged<String> onCode, required VoidCallback onFailed, required bool light}) => const SizedBox.shrink();
}

final cameraProvider = Provider<BarcodeCamera>((ref) => const NoCamera());
