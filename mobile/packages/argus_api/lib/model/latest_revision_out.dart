//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//
// @dart=2.18

// ignore_for_file: unused_element, unused_import
// ignore_for_file: always_put_required_named_parameters_first
// ignore_for_file: constant_identifier_names
// ignore_for_file: lines_longer_than_80_chars

part of openapi.api;

class LatestRevisionOut {
  /// Returns a new [LatestRevisionOut] instance.
  LatestRevisionOut({
    this.authoredBy,
    this.publishedAt,
    required this.revisionNumber,
    required this.state,
    required this.uid,
    required this.updatedAt,
  });

  String? authoredBy;

  DateTime? publishedAt;

  int revisionNumber;

  String state;

  String uid;

  DateTime updatedAt;

  @override
  bool operator ==(Object other) => identical(this, other) || other is LatestRevisionOut &&
    other.authoredBy == authoredBy &&
    other.publishedAt == publishedAt &&
    other.revisionNumber == revisionNumber &&
    other.state == state &&
    other.uid == uid &&
    other.updatedAt == updatedAt;

  @override
  int get hashCode =>
    // ignore: unnecessary_parenthesis
    (authoredBy == null ? 0 : authoredBy!.hashCode) +
    (publishedAt == null ? 0 : publishedAt!.hashCode) +
    (revisionNumber.hashCode) +
    (state.hashCode) +
    (uid.hashCode) +
    (updatedAt.hashCode);

  @override
  String toString() => 'LatestRevisionOut[authoredBy=$authoredBy, publishedAt=$publishedAt, revisionNumber=$revisionNumber, state=$state, uid=$uid, updatedAt=$updatedAt]';

  Map<String, dynamic> toJson() {
    final json = <String, dynamic>{};
    if (this.authoredBy != null) {
      json[r'authored_by'] = this.authoredBy;
    } else {
      json[r'authored_by'] = null;
    }
    if (this.publishedAt != null) {
      json[r'published_at'] = this.publishedAt!.toUtc().toIso8601String();
    } else {
      json[r'published_at'] = null;
    }
      json[r'revision_number'] = this.revisionNumber;
      json[r'state'] = this.state;
      json[r'uid'] = this.uid;
      json[r'updated_at'] = this.updatedAt.toUtc().toIso8601String();
    return json;
  }

  /// Returns a new [LatestRevisionOut] instance and imports its values from
  /// [value] if it's a [Map], null otherwise.
  // ignore: prefer_constructors_over_static_methods
  static LatestRevisionOut? fromJson(dynamic value) {
    if (value is Map) {
      final json = value.cast<String, dynamic>();

      // Ensure that the map contains the required keys.
      // Note 1: the values aren't checked for validity beyond being non-null.
      // Note 2: this code is stripped in release mode!
      assert(() {
        requiredKeys.forEach((key) {
          assert(json.containsKey(key), 'Required key "LatestRevisionOut[$key]" is missing from JSON.');
          assert(json[key] != null, 'Required key "LatestRevisionOut[$key]" has a null value in JSON.');
        });
        return true;
      }());

      return LatestRevisionOut(
        authoredBy: mapValueOfType<String>(json, r'authored_by'),
        publishedAt: mapDateTime(json, r'published_at', r''),
        revisionNumber: mapValueOfType<int>(json, r'revision_number')!,
        state: mapValueOfType<String>(json, r'state')!,
        uid: mapValueOfType<String>(json, r'uid')!,
        updatedAt: mapDateTime(json, r'updated_at', r'')!,
      );
    }
    return null;
  }

  static List<LatestRevisionOut> listFromJson(dynamic json, {bool growable = false,}) {
    final result = <LatestRevisionOut>[];
    if (json is List && json.isNotEmpty) {
      for (final row in json) {
        final value = LatestRevisionOut.fromJson(row);
        if (value != null) {
          result.add(value);
        }
      }
    }
    return result.toList(growable: growable);
  }

  static Map<String, LatestRevisionOut> mapFromJson(dynamic json) {
    final map = <String, LatestRevisionOut>{};
    if (json is Map && json.isNotEmpty) {
      json = json.cast<String, dynamic>(); // ignore: parameter_assignments
      for (final entry in json.entries) {
        final value = LatestRevisionOut.fromJson(entry.value);
        if (value != null) {
          map[entry.key] = value;
        }
      }
    }
    return map;
  }

  // maps a json object with a list of LatestRevisionOut-objects as value to a dart map
  static Map<String, List<LatestRevisionOut>> mapListFromJson(dynamic json, {bool growable = false,}) {
    final map = <String, List<LatestRevisionOut>>{};
    if (json is Map && json.isNotEmpty) {
      // ignore: parameter_assignments
      json = json.cast<String, dynamic>();
      for (final entry in json.entries) {
        map[entry.key] = LatestRevisionOut.listFromJson(entry.value, growable: growable,);
      }
    }
    return map;
  }

  /// The list of required keys that must be present in a JSON.
  static const requiredKeys = <String>{
    'revision_number',
    'state',
    'uid',
    'updated_at',
  };
}

