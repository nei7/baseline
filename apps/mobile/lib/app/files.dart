import 'dart:typed_data';

import 'package:file_picker/file_picker.dart';

import '../api/api_client.dart';

/// Takes a file from the server and puts it where the person says, under [name] unless they change
/// it. False when they changed their mind.
Future<bool> saveFile(Api api, String path, String name) async {
  final bytes = await api.download(path);
  return await FilePicker.saveFile(fileName: name, bytes: Uint8List.fromList(bytes)) != null;
}
