import 'package:file_picker/file_picker.dart';
import 'package:flutter/services.dart';

import '../api/api_client.dart';

/// Takes a file from the server and puts it where the person says, under [name] unless they change
/// it. False when they changed their mind.
Future<bool> saveFile(Api api, String path, String name) async {
  final bytes = await api.download(path);
  return await FilePicker.saveFile(fileName: name, bytes: Uint8List.fromList(bytes)) != null;
}

/// A picture the person chooses in Android's own window, which needs no permission; null when they
/// changed their mind. It comes as it is in the file: the picker could make it smaller, but forgets
/// which way up it was taken.
Future<Uint8List?> pickPicture() async {
  final file = await FilePicker.pickFile(type: FileType.image);
  if (file == null) return null;
  final bytes = await file.readAsBytes();
  try {
    // The copy the picker made for the app.
    await FilePicker.clearTemporaryFiles();
  } on PlatformException {
    // Android clears it when it needs the room.
  }
  return bytes;
}
