//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//
// @dart=2.18

// ignore_for_file: unused_element, unused_import
// ignore_for_file: always_put_required_named_parameters_first
// ignore_for_file: constant_identifier_names
// ignore_for_file: lines_longer_than_80_chars

part of openapi.api;

class IssueCommentCreate {
  /// Returns a new [IssueCommentCreate] instance.
  IssueCommentCreate({
    this.audience,
    this.author,
    required this.body,
    required this.uid,
  });

  IssueCommentCreateAudienceEnum? audience;

  String? author;

  String body;

  String uid;

  @override
  bool operator ==(Object other) => identical(this, other) || other is IssueCommentCreate &&
    other.audience == audience &&
    other.author == author &&
    other.body == body &&
    other.uid == uid;

  @override
  int get hashCode =>
    // ignore: unnecessary_parenthesis
    (audience == null ? 0 : audience!.hashCode) +
    (author == null ? 0 : author!.hashCode) +
    (body.hashCode) +
    (uid.hashCode);

  @override
  String toString() => 'IssueCommentCreate[audience=$audience, author=$author, body=$body, uid=$uid]';

  Map<String, dynamic> toJson() {
    final json = <String, dynamic>{};
    if (this.audience != null) {
      json[r'audience'] = this.audience;
    } else {
      json[r'audience'] = null;
    }
    if (this.author != null) {
      json[r'author'] = this.author;
    } else {
      json[r'author'] = null;
    }
      json[r'body'] = this.body;
      json[r'uid'] = this.uid;
    return json;
  }

  /// Returns a new [IssueCommentCreate] instance and imports its values from
  /// [value] if it's a [Map], null otherwise.
  // ignore: prefer_constructors_over_static_methods
  static IssueCommentCreate? fromJson(dynamic value) {
    if (value is Map) {
      final json = value.cast<String, dynamic>();

      // Ensure that the map contains the required keys.
      // Note 1: the values aren't checked for validity beyond being non-null.
      // Note 2: this code is stripped in release mode!
      assert(() {
        requiredKeys.forEach((key) {
          assert(json.containsKey(key), 'Required key "IssueCommentCreate[$key]" is missing from JSON.');
          assert(json[key] != null, 'Required key "IssueCommentCreate[$key]" has a null value in JSON.');
        });
        return true;
      }());

      return IssueCommentCreate(
        audience: IssueCommentCreateAudienceEnum.fromJson(json[r'audience']),
        author: mapValueOfType<String>(json, r'author'),
        body: mapValueOfType<String>(json, r'body')!,
        uid: mapValueOfType<String>(json, r'uid')!,
      );
    }
    return null;
  }

  static List<IssueCommentCreate> listFromJson(dynamic json, {bool growable = false,}) {
    final result = <IssueCommentCreate>[];
    if (json is List && json.isNotEmpty) {
      for (final row in json) {
        final value = IssueCommentCreate.fromJson(row);
        if (value != null) {
          result.add(value);
        }
      }
    }
    return result.toList(growable: growable);
  }

  static Map<String, IssueCommentCreate> mapFromJson(dynamic json) {
    final map = <String, IssueCommentCreate>{};
    if (json is Map && json.isNotEmpty) {
      json = json.cast<String, dynamic>(); // ignore: parameter_assignments
      for (final entry in json.entries) {
        final value = IssueCommentCreate.fromJson(entry.value);
        if (value != null) {
          map[entry.key] = value;
        }
      }
    }
    return map;
  }

  // maps a json object with a list of IssueCommentCreate-objects as value to a dart map
  static Map<String, List<IssueCommentCreate>> mapListFromJson(dynamic json, {bool growable = false,}) {
    final map = <String, List<IssueCommentCreate>>{};
    if (json is Map && json.isNotEmpty) {
      // ignore: parameter_assignments
      json = json.cast<String, dynamic>();
      for (final entry in json.entries) {
        map[entry.key] = IssueCommentCreate.listFromJson(entry.value, growable: growable,);
      }
    }
    return map;
  }

  /// The list of required keys that must be present in a JSON.
  static const requiredKeys = <String>{
    'body',
    'uid',
  };
}


class IssueCommentCreateAudienceEnum {
  /// Instantiate a new enum with the provided [value].
  const IssueCommentCreateAudienceEnum._(this.value);

  /// The underlying value of this enum member.
  final String value;

  @override
  String toString() => value;

  String toJson() => value;

  static const internal = IssueCommentCreateAudienceEnum._(r'internal');
  static const requester = IssueCommentCreateAudienceEnum._(r'requester');

  /// List of all possible values in this [enum][IssueCommentCreateAudienceEnum].
  static const values = <IssueCommentCreateAudienceEnum>[
    internal,
    requester,
  ];

  static IssueCommentCreateAudienceEnum? fromJson(dynamic value) => IssueCommentCreateAudienceEnumTypeTransformer().decode(value);

  static List<IssueCommentCreateAudienceEnum> listFromJson(dynamic json, {bool growable = false,}) {
    final result = <IssueCommentCreateAudienceEnum>[];
    if (json is List && json.isNotEmpty) {
      for (final row in json) {
        final value = IssueCommentCreateAudienceEnum.fromJson(row);
        if (value != null) {
          result.add(value);
        }
      }
    }
    return result.toList(growable: growable);
  }
}

/// Transformation class that can [encode] an instance of [IssueCommentCreateAudienceEnum] to String,
/// and [decode] dynamic data back to [IssueCommentCreateAudienceEnum].
class IssueCommentCreateAudienceEnumTypeTransformer {
  factory IssueCommentCreateAudienceEnumTypeTransformer() => _instance ??= const IssueCommentCreateAudienceEnumTypeTransformer._();

  const IssueCommentCreateAudienceEnumTypeTransformer._();

  String encode(IssueCommentCreateAudienceEnum data) => data.value;

  /// Decodes a [dynamic value][data] to a IssueCommentCreateAudienceEnum.
  ///
  /// If [allowNull] is true and the [dynamic value][data] cannot be decoded successfully,
  /// then null is returned. However, if [allowNull] is false and the [dynamic value][data]
  /// cannot be decoded successfully, then an [UnimplementedError] is thrown.
  ///
  /// The [allowNull] is very handy when an API changes and a new enum value is added or removed,
  /// and users are still using an old app with the old code.
  IssueCommentCreateAudienceEnum? decode(dynamic data, {bool allowNull = true}) {
    if (data != null) {
      switch (data) {
        case r'internal': return IssueCommentCreateAudienceEnum.internal;
        case r'requester': return IssueCommentCreateAudienceEnum.requester;
        default:
          if (!allowNull) {
            throw ArgumentError('Unknown enum value to decode: $data');
          }
      }
    }
    return null;
  }

  /// Singleton [IssueCommentCreateAudienceEnumTypeTransformer] instance.
  static IssueCommentCreateAudienceEnumTypeTransformer? _instance;
}


