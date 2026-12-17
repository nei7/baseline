import 'package:flutter/services.dart';

const _channel = MethodChannel('baseline/device');

/// The time zone of the phone by its name, such as `Europe/Warsaw`.
Future<String> deviceTimeZone() async {
  try {
    return await _channel.invokeMethod<String>('timeZone') ?? 'Europe/Warsaw';
  } on MissingPluginException {
    return 'Europe/Warsaw';
  }
}
