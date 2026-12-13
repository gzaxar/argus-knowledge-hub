//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//
// @dart=2.18

// ignore_for_file: unused_element, unused_import
// ignore_for_file: always_put_required_named_parameters_first
// ignore_for_file: constant_identifier_names
// ignore_for_file: lines_longer_than_80_chars

part of openapi.api;

class ApiClient {
  ApiClient({this.basePath = 'http://localhost', this.authentication,});

  final String basePath;
  final Authentication? authentication;

  var _client = Client();
  final _defaultHeaderMap = <String, String>{};

  /// Returns the current HTTP [Client] instance to use in this class.
  ///
  /// The return value is guaranteed to never be null.
  Client get client => _client;

  /// Requests to use a new HTTP [Client] in this class.
  set client(Client newClient) {
    _client = newClient;
  }

  Map<String, String> get defaultHeaderMap => _defaultHeaderMap;

  void addDefaultHeader(String key, String value) {
     _defaultHeaderMap[key] = value;
  }

  // We don't use a Map<String, String> for queryParams.
  // If collectionFormat is 'multi', a key might appear multiple times.
  Future<Response> invokeAPI(
    String path,
    String method,
    List<QueryParam> queryParams,
    Object? body,
    Map<String, String> headerParams,
    Map<String, String> formParams,
    String? contentType,
  ) async {
    await authentication?.applyToParams(queryParams, headerParams);

    headerParams.addAll(_defaultHeaderMap);
    if (contentType != null) {
      headerParams['Content-Type'] = contentType;
    }

    final urlEncodedQueryParams = queryParams.map((param) => '$param');
    final queryString = urlEncodedQueryParams.isNotEmpty ? '?${urlEncodedQueryParams.join('&')}' : '';
    final uri = Uri.parse('$basePath$path$queryString');

    try {
      // Special case for uploading a single file which isn't a 'multipart/form-data'.
      if (
        body is MultipartFile && (contentType == null ||
        !contentType.toLowerCase().startsWith('multipart/form-data'))
      ) {
        final request = StreamedRequest(method, uri);
        request.headers.addAll(headerParams);
        request.contentLength = body.length;
        body.finalize().listen(
          request.sink.add,
          onDone: request.sink.close,
          // ignore: avoid_types_on_closure_parameters
          onError: (Object error, StackTrace trace) => request.sink.close(),
          cancelOnError: true,
        );
        final response = await _client.send(request);
        return Response.fromStream(response);
      }

      if (body is MultipartRequest) {
        final request = MultipartRequest(method, uri);
        request.fields.addAll(body.fields);
        request.files.addAll(body.files);
        request.headers.addAll(body.headers);
        request.headers.addAll(headerParams);
        final response = await _client.send(request);
        return Response.fromStream(response);
      }

      final msgBody = contentType == 'application/x-www-form-urlencoded'
        ? formParams
        : await serializeAsync(body);
      final nullableHeaderParams = headerParams.isEmpty ? null : headerParams;

      switch(method) {
        case 'POST': return await _client.post(uri, headers: nullableHeaderParams, body: msgBody,);
        case 'PUT': return await _client.put(uri, headers: nullableHeaderParams, body: msgBody,);
        case 'DELETE': return await _client.delete(uri, headers: nullableHeaderParams, body: msgBody,);
        case 'PATCH': return await _client.patch(uri, headers: nullableHeaderParams, body: msgBody,);
        case 'HEAD': return await _client.head(uri, headers: nullableHeaderParams,);
        case 'GET': return await _client.get(uri, headers: nullableHeaderParams,);
      }
    } on SocketException catch (error, trace) {
      throw ApiException.withInner(
        HttpStatus.badRequest,
        'Socket operation failed: $method $path',
        error,
        trace,
      );
    } on TlsException catch (error, trace) {
      throw ApiException.withInner(
        HttpStatus.badRequest,
        'TLS/SSL communication failed: $method $path',
        error,
        trace,
      );
    } on IOException catch (error, trace) {
      throw ApiException.withInner(
        HttpStatus.badRequest,
        'I/O operation failed: $method $path',
        error,
        trace,
      );
    } on ClientException catch (error, trace) {
      throw ApiException.withInner(
        HttpStatus.badRequest,
        'HTTP connection failed: $method $path',
        error,
        trace,
      );
    } on Exception catch (error, trace) {
      throw ApiException.withInner(
        HttpStatus.badRequest,
        'Exception occurred: $method $path',
        error,
        trace,
      );
    }

    throw ApiException(
      HttpStatus.badRequest,
      'Invalid HTTP operation: $method $path',
    );
  }

  Future<dynamic> deserializeAsync(String value, String targetType, {bool growable = false,}) async =>
    // ignore: deprecated_member_use_from_same_package
    deserialize(value, targetType, growable: growable);

  @Deprecated('Scheduled for removal in OpenAPI Generator 6.x. Use deserializeAsync() instead.')
  dynamic deserialize(String value, String targetType, {bool growable = false,}) {
    // Remove all spaces. Necessary for regular expressions as well.
    targetType = targetType.replaceAll(' ', ''); // ignore: parameter_assignments

    // If the expected target type is String, nothing to do...
    return targetType == 'String'
      ? value
      : fromJson(json.decode(value), targetType, growable: growable);
  }

  // ignore: deprecated_member_use_from_same_package
  Future<String> serializeAsync(Object? value) async => serialize(value);

  @Deprecated('Scheduled for removal in OpenAPI Generator 6.x. Use serializeAsync() instead.')
  String serialize(Object? value) => value == null ? '' : json.encode(value);

  /// Returns a native instance of an OpenAPI class matching the [specified type][targetType].
  static dynamic fromJson(dynamic value, String targetType, {bool growable = false,}) {
    try {
      switch (targetType) {
        case 'String':
          return value is String ? value : value.toString();
        case 'int':
          return value is int ? value : int.parse('$value');
        case 'double':
          return value is double ? value : double.parse('$value');
        case 'bool':
          if (value is bool) {
            return value;
          }
          final valueString = '$value'.toLowerCase();
          return valueString == 'true' || valueString == '1';
        case 'DateTime':
          return value is DateTime ? value : DateTime.tryParse(value);
        case 'AIStatus':
          return AIStatus.fromJson(value);
        case 'ActivityAction':
          return ActivityAction.fromJson(value);
        case 'ActivityChange':
          return ActivityChange.fromJson(value);
        case 'ActivityIn':
          return ActivityIn.fromJson(value);
        case 'AddressIn':
          return AddressIn.fromJson(value);
        case 'ApproveAction':
          return ApproveAction.fromJson(value);
        case 'AskConversationDetail':
          return AskConversationDetail.fromJson(value);
        case 'AskConversationOut':
          return AskConversationOut.fromJson(value);
        case 'AskFeedbackIn':
          return AskFeedbackIn.fromJson(value);
        case 'AskFeedbackOut':
          return AskFeedbackOut.fromJson(value);
        case 'AskMessageOut':
          return AskMessageOut.fromJson(value);
        case 'AskStep':
          return AskStep.fromJson(value);
        case 'AssetCommentCreate':
          return AssetCommentCreate.fromJson(value);
        case 'AssetCommentOut':
          return AssetCommentOut.fromJson(value);
        case 'AssetCreate':
          return AssetCreate.fromJson(value);
        case 'AssetHistoryOut':
          return AssetHistoryOut.fromJson(value);
        case 'AssetLabelCreate':
          return AssetLabelCreate.fromJson(value);
        case 'AssetLabelOut':
          return AssetLabelOut.fromJson(value);
        case 'AssetOut':
          return AssetOut.fromJson(value);
        case 'AssetUpdate':
          return AssetUpdate.fromJson(value);
        case 'AssistIn':
          return AssistIn.fromJson(value);
        case 'AttachmentOut':
          return AttachmentOut.fromJson(value);
        case 'CapabilitiesOut':
          return CapabilitiesOut.fromJson(value);
        case 'CaptureIn':
          return CaptureIn.fromJson(value);
        case 'ChatAttachment':
          return ChatAttachment.fromJson(value);
        case 'ChatAttachmentOut':
          return ChatAttachmentOut.fromJson(value);
        case 'ChatIn':
          return ChatIn.fromJson(value);
        case 'CloseReviewIn':
          return CloseReviewIn.fromJson(value);
        case 'DecideIn':
          return DecideIn.fromJson(value);
        case 'DecideReplacementIn':
          return DecideReplacementIn.fromJson(value);
        case 'DecisionIn':
          return DecisionIn.fromJson(value);
        case 'DeviceIn':
          return DeviceIn.fromJson(value);
        case 'DocumentCreate':
          return DocumentCreate.fromJson(value);
        case 'DocumentOut':
          return DocumentOut.fromJson(value);
        case 'DocumentRelationCreate':
          return DocumentRelationCreate.fromJson(value);
        case 'DocumentRelationOut':
          return DocumentRelationOut.fromJson(value);
        case 'DocumentRevisionCreate':
          return DocumentRevisionCreate.fromJson(value);
        case 'DocumentRevisionOut':
          return DocumentRevisionOut.fromJson(value);
        case 'DocumentRevisionUpdate':
          return DocumentRevisionUpdate.fromJson(value);
        case 'DocumentUpdate':
          return DocumentUpdate.fromJson(value);
        case 'DraftDocumentIn':
          return DraftDocumentIn.fromJson(value);
        case 'DraftDocumentOut':
          return DraftDocumentOut.fromJson(value);
        case 'FeaturesOut':
          return FeaturesOut.fromJson(value);
        case 'GlobalValueOut':
          return GlobalValueOut.fromJson(value);
        case 'GraphEdgeOut':
          return GraphEdgeOut.fromJson(value);
        case 'GraphNodeOut':
          return GraphNodeOut.fromJson(value);
        case 'GraphOut':
          return GraphOut.fromJson(value);
        case 'GuideIn':
          return GuideIn.fromJson(value);
        case 'HTTPValidationError':
          return HTTPValidationError.fromJson(value);
        case 'InstallOneIn':
          return InstallOneIn.fromJson(value);
        case 'IssueCommentCreate':
          return IssueCommentCreate.fromJson(value);
        case 'IssueCommentOut':
          return IssueCommentOut.fromJson(value);
        case 'IssueCreate':
          return IssueCreate.fromJson(value);
        case 'IssueOut':
          return IssueOut.fromJson(value);
        case 'IssueUpdate':
          return IssueUpdate.fromJson(value);
        case 'LatestRevisionOut':
          return LatestRevisionOut.fromJson(value);
        case 'MapLayerOut':
          return MapLayerOut.fromJson(value);
        case 'MeOut':
          return MeOut.fromJson(value);
        case 'MentionedObject':
          return MentionedObject.fromJson(value);
        case 'MyWorkspaceOut':
          return MyWorkspaceOut.fromJson(value);
        case 'ObservationIn':
          return ObservationIn.fromJson(value);
        case 'OutcomeIn':
          return OutcomeIn.fromJson(value);
        case 'PortIn':
          return PortIn.fromJson(value);
        case 'ReplaceIn':
          return ReplaceIn.fromJson(value);
        case 'ReshapeIn':
          return ReshapeIn.fromJson(value);
        case 'ReshapeSave':
          return ReshapeSave.fromJson(value);
        case 'RevokeIn':
          return RevokeIn.fromJson(value);
        case 'SchemaOut':
          return SchemaOut.fromJson(value);
        case 'SemanticEdgeOut':
          return SemanticEdgeOut.fromJson(value);
        case 'SemanticGraphOut':
          return SemanticGraphOut.fromJson(value);
        case 'SiteRef':
          return SiteRef.fromJson(value);
        case 'SourceIn':
          return SourceIn.fromJson(value);
        case 'SubscriptionIn':
          return SubscriptionIn.fromJson(value);
        case 'SwapIn':
          return SwapIn.fromJson(value);
        case 'TransitionIn':
          return TransitionIn.fromJson(value);
        case 'UploadIn':
          return UploadIn.fromJson(value);
        case 'ValidationError':
          return ValidationError.fromJson(value);
        default:
          dynamic match;
          if (value is List && (match = _regList.firstMatch(targetType)?.group(1)) != null) {
            return value
              .map<dynamic>((dynamic v) => fromJson(v, match, growable: growable,))
              .toList(growable: growable);
          }
          if (value is Set && (match = _regSet.firstMatch(targetType)?.group(1)) != null) {
            return value
              .map<dynamic>((dynamic v) => fromJson(v, match, growable: growable,))
              .toSet();
          }
          if (value is Map && (match = _regMap.firstMatch(targetType)?.group(1)) != null) {
            return Map<String, dynamic>.fromIterables(
              value.keys.cast<String>(),
              value.values.map<dynamic>((dynamic v) => fromJson(v, match, growable: growable,)),
            );
          }
      }
    } on Exception catch (error, trace) {
      throw ApiException.withInner(HttpStatus.internalServerError, 'Exception during deserialization.', error, trace,);
    }
    throw ApiException(HttpStatus.internalServerError, 'Could not find a suitable class for deserialization',);
  }
}

/// Primarily intended for use in an isolate.
class DeserializationMessage {
  const DeserializationMessage({
    required this.json,
    required this.targetType,
    this.growable = false,
  });

  /// The JSON value to deserialize.
  final String json;

  /// Target type to deserialize to.
  final String targetType;

  /// Whether to make deserialized lists or maps growable.
  final bool growable;
}

/// Primarily intended for use in an isolate.
Future<dynamic> decodeAsync(DeserializationMessage message) async {
  // Remove all spaces. Necessary for regular expressions as well.
  final targetType = message.targetType.replaceAll(' ', '');

  // If the expected target type is String, nothing to do...
  return targetType == 'String'
    ? message.json
    : json.decode(message.json);
}

/// Primarily intended for use in an isolate.
Future<dynamic> deserializeAsync(DeserializationMessage message) async {
  // Remove all spaces. Necessary for regular expressions as well.
  final targetType = message.targetType.replaceAll(' ', '');

  // If the expected target type is String, nothing to do...
  return targetType == 'String'
    ? message.json
    : ApiClient.fromJson(
        json.decode(message.json),
        targetType,
        growable: message.growable,
      );
}

/// Primarily intended for use in an isolate.
Future<String> serializeAsync(Object? value) async => value == null ? '' : json.encode(value);
